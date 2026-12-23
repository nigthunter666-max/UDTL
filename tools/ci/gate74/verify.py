"""Check exported evidence, not a source of authentication. Supply JSON objects, not SQL."""
import sys,json,re
from datetime import datetime
def check(ok):
 if not ok:raise ValueError('incomplete or inconsistent evidence')
def ts(s):return datetime.fromisoformat(s.replace('Z','+00:00'))
def verify(n,obs,state,rollback):
 check(obs['scenario']==state['s']==n and len({obs['observer'],obs['holder'],obs['waiter']})==3)
 k=int(state['actor_key'])
 check(str(k)==obs['actor_key'] and (k>>32)&0xffffffff==obs['high'] and k&0xffffffff==obs['low'] and obs['objsubid']==1)
 check(obs['holder'] in obs['blockers'] and state['serial_state_ok'] is True)
 check(state['points']==40 and state['entries']==state['ratings']==state['receipts']==state['awards']==state['winners']==1)
 check(state['linked'] is True and state['retry_ok'] is True)
 check(state['win']==('04600494223013' if n in (1,4) else '04600494694202'))
 t={r['side']:r for r in state['timeline']}
 check(len(t)==len(state['timeline']) and set(t)==(set('ABR') if n%2 else set('BR')))
 b=t['B'];observed=ts(obs['observed'])
 check(b['backend']==obs['waiter'] and ts(obs['holder_start'])<=ts(obs['waiter_start'])<=ts(b['entered'])<=observed<=ts(b['acquired'])<=ts(b['finished'])<=ts(t['R']['entered']))
 check(b['outcome']==('duplicate' if n%2 else 'created') and t['R']['outcome']=='duplicate')
 if n%2:
  check(t['A']['backend']==obs['holder'] and ts(t['A']['acquired'])<=observed<=ts(t['A']['finished'])<=ts(b['acquired']))
 else:
  pat=r'intentional_full_rollback case=(\d+) pid=(\d+) actor_key=(-?\d+) entered=(.+?) at=(\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(?:\.\d+)?[+-]\d\d(?::?\d\d)?)'
  m=re.search(pat,rollback)
  check(m and tuple(map(int,m.groups()[:3]))==(n,obs['holder'],k))
  check(ts(m[4])<=observed<=ts(m[5])<=ts(b['acquired']))
if __name__=='__main__':
 data=json.load(open(sys.argv[1]))
 for n in range(1,5):
  r=data[str(n)];verify(n,r['observer'],r['state'],r.get('rollback',''))
 print('Overlap and state evidence structurally consistent. Check original logs, target, locale and ACL separately.')
