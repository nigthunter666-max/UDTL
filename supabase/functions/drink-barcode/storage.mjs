function missing(error) {
  return ['NoSuchKey','NoSuchBucket','404'].includes(String(error.statusCode)) || error.status===404 || /^(?:Bucket |Object |The resource was )?not found\.?$/i.test(error.message);
}
function privateFiles(storage,bucket,fileSizeLimit){
  const objects=storage.from(bucket);
  let ready=false;
  async function ensureBucket(){
    if(ready)return;
    const {data,error}=await storage.getBucket(bucket);
    if(error&&!missing(error))throw error;
    if(!data){
      await storage.createBucket(bucket,{public:false,fileSizeLimit,allowedMimeTypes:['application/json']});
      const result=await storage.getBucket(bucket);
      if(!result.data||result.data.public)throw Error('storage');
    }else if(data.public)throw Error('storage');
    ready=true
  }
  async function read(path){
    const {data,error}=await objects.download(path,{}, {cache:'no-store'});
    if(error){if(missing(error))return null;throw error}
    return JSON.parse(await data.text())
  }
  return {
    read,
    async insert(path,value){
      await ensureBucket();
      const {error}=await objects.upload(path,JSON.stringify(value),{
        contentType:'application/json',cacheControl:'0',upsert:false
      });
      if(!error)return value;
      const winner=await read(path);
      if(!winner)throw error;
      return winner
    },
    async countPending(){
      await ensureBucket();
      let total=0;
      for(let offset=0;;offset+=100){
        const {data,error}=await objects.list('pending',{limit:100,offset,sortBy:{column:'name',order:'asc'}});
        if(error)throw error;
        total+=data.filter(file=>/^\d{14}\.json$/.test(file.name)).length;
        if(data.length<100)return total
      }
    },
    async pending(){
      await ensureBucket();
      const {data,error}=await objects.list('pending',{limit:5,sortBy:{column:'created_at',order:'asc'}});
      if(error)throw error;
      return data.map(file=>file.name)
    },
    async remove(path){
      const {error}=await objects.remove([path]);
      if(error)throw error
    }
  }
}
export const catalogueStore=storage=>({...privateFiles(storage,'udtl-drink-codes-v1',2048),files:privateFiles(storage,'udtl-catalogue-v1',160000)});
