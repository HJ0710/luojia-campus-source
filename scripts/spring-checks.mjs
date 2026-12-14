// Run each geometry or navigation check in its own process to bound peak memory.
import {spawnSync} from 'node:child_process';
import {mkdirSync,renameSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {stripVTControlCharacters} from 'node:util';

const root=new URL('../',import.meta.url),cwd=fileURLToPath(root);
const modes=[[],['--mobile'],['--lite'],['--mobile','--lite']];
const jobs=[
  ['avenue-floor'],['ying'],['ying-garden'],['ying-garden','--lite'],
  ...modes.map(flags=>['cherry',...flags]),
  ...modes.map(flags=>['xinghu-bank',...flags]),
  ['guiyuan'],['terrain'],['xinghu']
];

// The report ships with the website. Keep filenames relative to the project
// and suppress other machine-specific paths, including paths in stack traces.
function clean(value){
  return stripVTControlCharacters(value??'').replaceAll('\r\n','\n').trim()
    .replaceAll(root.href,'./').replaceAll(cwd,'./').replaceAll(cwd.replaceAll('\\','/'),'./')
    .replace(/file:\/\/[^\n'"<>)]*|[A-Za-z]:[\\/][^\n'"<>)]*|\\\\[^\n'"<>)]*/gi,'<path>')
    .replace(/(^|[\s('"=])\/(?!\/)[^\n'"<>)]*/gm,'$1<path>');
}
function output(text){
  try{return JSON.parse(text)}catch{return text}
}

const started=new Date();
const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(started);
const checks=[];
for(const [name,...flags] of jobs){
  const args=[`scripts/${name}-check.mjs`,...flags],command=['node',...args].join(' ');
  const child=spawnSync(process.execPath,args,{cwd,encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024});
  const passed=child.status===0&&!child.error&&!child.signal;
  const check={command,exitCode:child.status,passed,stdout:output(clean(child.stdout))};
  if(child.signal)check.signal=child.signal;
  if(child.error)check.error=clean(child.error.message);
  if(child.stderr)check.stderr=clean(child.stderr);
  checks.push(check);
  console.log(`${passed?'PASS':'FAIL'} ${command}`);
  if(!passed)console.error(check.error||check.stderr||check.signal||check.stdout);
}
const failed=checks.filter(check=>!check.passed).length;
const report={date,timeZone:'Asia/Shanghai',startedAt:started.toISOString(),finishedAt:new Date().toISOString(),
  passed:failed===0,total:checks.length,failed,checks};
const dir=new URL('reports/',root),file=new URL('spring-checks.json',dir);
const temporary=new URL(`spring-checks.${process.pid}.tmp`,dir);
mkdirSync(dir,{recursive:true});
writeFileSync(temporary,JSON.stringify(report,null,2)+'\n');
renameSync(temporary,file);
console.log(`${checks.length-failed}/${checks.length} passed. Report saved to reports/spring-checks.json`);
if(failed)process.exitCode=1;
