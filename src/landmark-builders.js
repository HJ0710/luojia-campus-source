import {makePavilion} from './campus/xinghu-park.js';
import {makeTeaching} from './campus/teaching.js';
import {makePlaza} from './plaza.js';
import {makeYing} from './campus/ying.js';
import {makeAdmin} from './campus/admin.js';
import * as I from './campus/info.js';
import * as X from './campus/xinghu.js';
import * as L from './campus/library.js';
import * as S from './campus/science.js';
import * as D from './campus/landmarks.js';

// Both the worker and its main-thread fallback build in local coordinates.
const builders=new Map([
  ['国立武汉大学牌楼',({assets,grain,low})=>makePlaza(assets,grain,low).scene],
  ['当代楼与高等研究院',L.makeContemporary],
  ['文理学部第五教学楼',L.makeTeachingFive],
  ['图书馆总馆',L.makeLibrary],
  ['老斋舍与老图书馆',makeYing],
  ['宋卿体育馆',D.makeSongqing],
  ['鲲鹏广场',D.makeKunpeng],
  ['万林艺术博物馆',D.makeWanlin],
  ['行政楼与九一二南看台',makeAdmin],
  ['老理学院',S.makeScience],
  ['人文馆',S.makeHumanities],
  ['星湖 · 博望亭',makePavilion],
  ['信息学部主教',makeTeaching],
  ['信息科学分馆',I.makeInfo],
  ['竹园田径场主席台',I.makeInfoGrandstand],
  ['竹园体育馆',I.makeBambooGym],
  ['珞瑜门',X.makeLuoyuGate],
  ['测绘遥感信息工程实验室',X.makeLiesmars],
  ['星湖综合实验大楼',X.makeXinghu],
]);
export function buildLandmark(name,opts){
  const build=builders.get(name);
  if(!build)throw new Error('Unknown landmark '+name);
  return build(opts);
}

export const landmarkNames = [...builders.keys()];
