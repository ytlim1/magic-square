import {task,infer} from './inference.mjs';
self.onmessage=({data})=>{
  try{self.postMessage(infer(task(data.input,data.context,data.token,data.maxWork)))}
  catch{self.postMessage('')}
};
