import {readFileSync} from 'node:fs';
import {basename} from 'node:path';

const paths=process.argv.slice(2),frames=[],startup=[],stream=[];
const valid=n=>Number.isFinite(n)&&n>=0;
const show=n=>valid(n)?n:'—';
const seconds=n=>valid(n)?(n/1000).toFixed(2):'—';
const group=(...numbers)=>numbers.map(show).join('/');
function warn(message){console.log(message);process.exitCode=1}

function add(d,name,source){
  if(d?.format!=='luojia-device-1')return warn(`${name} 缺少 luojia-device-1 报告，已跳过。`);
  const f=d.frameTiming??{},r=f.recent??{},g=d.render??{};
  const a=d.stream?.landmarks??{},b=d.stream?.terrain??{};
  const mode=g.mode==='balanced'?'标准':g.mode==='lite'?'轻量':'—';
  const short=!(valid(f.activeMs)&&f.activeMs>=60000&&valid(r.intervals)&&r.intervals>=1000);
  const id=frames.length;
  startup.push({报告:name,来源:source,档位:mode,绘图分辨率:`${show(g.width)}×${show(g.height)}`,
    '可操作 ms':show(d.readyMs),'细节就绪 ms':show(d.detailReadyMs),采样:short?'样本不足':'已记录'});
  frames.push({'活动 s':seconds(f.activeMs),平均FPS:show(f.meanFps),总间隔:show(f.validIntervals),近期间隔:show(r.intervals),
    'P95 ms':show(r.p95Ms),'P99 ms':show(r.p99Ms),'>100ms 长帧':show(f.intervalsOver100ms),WebGL丢失:show(d.contextLosses)});
  stream.push({'地标 现/峰/限/回收':group(a.active,a.peak,a.limit,a.evicted),
    '地形 现/采样峰/总/回收':group(b.active,b.sampledPeak,b.total,b.evicted),
    地标错误:show(a.errors),Worker回退:show(a.workerFallbacks),待处理:show(d.stream?.pending)});
  const missing=[startup[id],frames[id],stream[id]].flatMap(row=>Object.keys(row).filter(k=>k!=='报告'&&String(row[k]).includes('—')));
  if(missing.length)console.log(`[${id}] ${name} 的${missing.join('、')}有缺失、无效或尚未就绪的值，已用 — 标记。`);
}

if(!paths.length)warn('用法  node scripts/device-summary.mjs luojia-device.json [shots/diagnose.json …]');
for(const path of paths){
  const name=basename(path);
  let data;
  try{data=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''))}
  catch(e){warn(`${name} ${e instanceof SyntaxError?'JSON 格式错误':`读取失败（${e.code}）`}，已跳过。`);continue}
  if(Array.isArray(data?.rows)){
    if(!data.rows.length)warn(`${name} 没有可汇总的记录。`);
    const simulated=/emulat|simulat|模拟/i.test(data.method??'')||name==='diagnose.json';
    data.rows.forEach((row,i)=>add(row?.download,`${name} #${i+1}`,simulated?'桌面模拟':'来源未核实'));
  }else add(data,name,'来源未核实');
}
if(frames.length){
  for(const table of [startup,frames,stream])console.table(table);
  console.log('三张表按同一行号对应。平均帧率和长帧为活动期间累计值，P95 与 P99 仅覆盖近期帧间隔。');
  console.log('活动不足 60 秒或近期少于 1000 个间隔时提示样本不足。单次导出无法确认设备类型或判定真机综合表现。');
  if(startup.some(row=>row.来源==='桌面模拟'))console.log('桌面模拟的横竖屏记录可能来自同一次运行，累计统计可能重叠。');
}
