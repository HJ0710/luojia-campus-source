import {createDecoder,payload,buffersOf} from './terrain-decode.js';
const accept=createDecoder();
self.onmessage=async({data:{name,value}})=>{
  try{
    const result=accept(name,await payload(value));
    if(result)self.postMessage(result,buffersOf(result));
  }catch(error){self.postMessage({error:error.stack||String(error)})}
};
