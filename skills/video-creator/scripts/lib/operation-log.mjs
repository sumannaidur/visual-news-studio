// Local CLI observations; no network, no credit accounting, no raw argv.
import {appendFile,mkdir,lstat,realpath} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
export async function observeCli(label,argv,fn,passed=()=>true){
 const at=new Date().toISOString(),start=performance.now();
 let outcome='success',error=null;
 try{const result=await fn();if(!passed(result)){outcome='failed';error=Error('returned '+result.status);}return result;}
 catch(e){outcome='failed';error=e;throw e;}
 finally{
  try{
   const i=argv.indexOf('--project'),root=await realpath(resolve(i>=0?argv[i+1]:'.'));
   if(!(await lstat(join(root,'project.json'))).isFile())throw Error('no project');
   const dir=join(root,'telemetry');await mkdir(dir,{recursive:true});
   if(await realpath(dir)!==dir)throw Error('linked telemetry');
   const file=join(dir,'operations.jsonl');
   try{if((await lstat(file)).isSymbolicLink())throw Error('linked telemetry file');}catch(e){if(e.code!=='ENOENT')throw e;}
   const row={at,label:'cli:'+label,fingerprint:hash(JSON.stringify(argv)),elapsed_seconds:(performance.now()-start)/1000,outcome};
   if(error){const message=String(error.message??error);row.error_type=error.name??'Error';row.error_fingerprint=hash(message);row.error_message=message.split(root).join('<project>').slice(0,1200);}
   await appendFile(file,JSON.stringify(row)+'\n',{encoding:'utf8',mode:0o600});
  }catch{/* diagnostic logging cannot change the render verdict */}
 }
}
