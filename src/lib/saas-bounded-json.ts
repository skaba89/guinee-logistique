export class BodyLimitError extends Error {}

export async function boundedJson(request:Request,maxBytes:number):Promise<unknown>{
 const declared=request.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>maxBytes))throw new BodyLimitError('Invalid or excessive content length');
 if(!request.body)throw new SyntaxError('Missing body');
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0,text='';
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;
   if(bytes>maxBytes){await reader.cancel().catch(()=>{});throw new BodyLimitError('Body too large');}
   text+=decoder.decode(value,{stream:true});
  }
  text+=decoder.decode();
  return JSON.parse(text);
 }finally{reader.releaseLock();}
}
