/* 《不朽：大明长歌》Demo 引擎
 * 3D 街市（Three.js）+ 2D 店内流程（对话 / 选择支 / 史料卡 / 操作环节）
 */
(function () {
'use strict';
const D = window.DEMO, T = window.THREE;
const $ = id => document.getElementById(id);
const show = n => n.classList.remove('hidden');
const hide = n => n.classList.add('hidden');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ================= DOM ================= */
const viewport = $('viewport'), hud = $('hud'), curtain = $('curtain'),
      curtainInner = $('curtainInner'), curtainNext = $('curtainNext'),
      shopLayer = $('shopLayer'), interior = $('interior'),
      charLeft = $('charLeft'), charRight = $('charRight'),
      dlgWrap = $('dlgWrap'), dlgWho = $('dlgWho'), dlgNote = $('dlgNote'), dlgText = $('dlgText'),
      choiceWrap = $('choiceWrap'), choiceTitle = $('choiceTitle'), choiceList = $('choiceList'),
      miniWrap = $('miniWrap'), miniSteps = $('miniSteps'), miniDesc = $('miniDesc'),
      heatWrap = $('heatWrap'), heatNeedle = $('heatNeedle'), miniResult = $('miniResult'),
      cardMask = $('cardMask'), shopHint = $('shopHint');

/* ================= 全局状态 ================= */
let phase = 'intro';           // intro | streetIntro | street | shop | epilogue
let seq = [], seqIdx = 0;      // 开幕 / 尾声字幕序列
let queue = [];                // 店内步骤队列
let curShop = null;
let visited = new Set();
let explored = new Set();
let paused = true;
let introMode = 'dark';
let seals = {}, storyChoice = '', prophecyText = '';
let holdRAF = 0;
function allShops() { return D.shops.concat(D.extraShops || []); }

/* ================= 3D ================= */
let renderer, scene, camera, player, playerShadow, raycaster, ndc;
let playerY = 0;
const WORLD_SCALE = 1.50;
const FURNISHING_SCALE = 1.12;
const STREET_EXT = 66.0; // 主街南延 66m（南门 166 -> 232，上元广场同步南移 66m），确保全城 18 间店铺扩容后互不挤压且留足 6m+ 宽胡同

// 差异化单店建筑外壳扩容参数与零重叠街区坐标表：
// - sx/sy/sz 仅扩容建筑外壳（长宽高）与家具间距，室内家具/展品通过刚性簇逆缩放严格保持原尺寸（不放大书柜、地球仪、桌椅、染缸等）
// - px/pz 精确对齐街檐（全街前檐严守 |X| >= 13.6m，不侵占公共主街与路灯），邻店之间留 6.1m~10.3m 净距，零穿模
const SHOP_LAYOUT_SOLVED = {
  // 5 家主线核心店铺
  tea:              { px: -26.49, pz:  27.56, doorX: -10.20, doorZ:  27.56, sx: 1.24, sy: 1.18, sz: 1.24 },
  silk:             { px:  29.50, pz:  57.00, doorX:  10.20, doorZ:  57.00, sx: 1.22, sy: 1.16, sz: 1.26 },
  arms:             { px: -24.71, pz: 102.93, doorX: -10.20, doorZ: 102.93, sx: 1.20, sy: 1.16, sz: 1.24 },
  porcelain:        { px:  24.14, pz: 140.27, doorX:  10.20, doorZ: 140.27, sx: 1.26, sy: 1.18, sz: 1.28 },
  foreign:          { px: -32.99, pz: 171.91, doorX: -10.20, doorZ: 171.91, sx: 1.34, sy: 1.22, sz: 1.36 },
  // 9 家沿街商铺
  jiusi:            { px: -14.78, pz:  -9.28, doorX: -10.20, doorZ:  -9.28, sx: 1.36, sy: 1.22, sz: 1.32 },
  mihang:           { px:  14.76, pz:  -9.04, doorX:  10.20, doorZ:  -9.04, sx: 1.34, sy: 1.22, sz: 1.30 },
  shufang:          { px:  14.79, pz:  18.23, doorX:  10.20, doorZ:  18.23, sx: 1.38, sy: 1.24, sz: 1.34 },
  jishitang:        { px: -22.86, pz:  67.29, doorX: -10.20, doorZ:  67.29, sx: 1.32, sy: 1.22, sz: 1.38 },
  songyan:          { px:  22.86, pz:  98.15, doorX:  10.20, doorZ:  98.15, sx: 1.34, sy: 1.22, sz: 1.38 },
  ranfang:          { px: -14.87, pz: 135.54, doorX: -10.20, doorZ: 135.54, sx: 1.40, sy: 1.24, sz: 1.34 },
  fuji:             { px:  22.73, pz: 182.50, doorX:  10.20, doorZ: 182.50, sx: 1.32, sy: 1.22, sz: 1.36 },
  guangyuan:        { px: -22.86, pz: 214.68, doorX: -10.20, doorZ: 214.68, sx: 1.34, sy: 1.22, sz: 1.38 },
  ruibao:           { px:  22.73, pz: 214.55, doorX:  10.20, doorZ: 214.55, sx: 1.32, sy: 1.22, sz: 1.36 },
  // 4 家上元广场商铺
  plaza_lantern:    { px:  30.50, pz: 251.00, doorX:  21.70, doorZ: 247.70, sx: 1.30, sy: 1.20, sz: 1.32 },
  plaza_goods:      { px:  42.50, pz: 290.00, doorX:  34.10, doorZ: 285.60, sx: 1.30, sy: 1.20, sz: 1.32 },
  plaza_embroidery: { px: -30.50, pz: 251.00, doorX: -21.70, doorZ: 247.70, sx: 1.30, sy: 1.20, sz: 1.32 },
  plaza_teastall:   { px: -42.50, pz: 290.00, doorX: -34.00, doorZ: 285.60, sx: 1.32, sy: 1.20, sz: 1.34 }
};

// 全城 18 间商铺精确建筑结构白名单（外墙、屋顶、台基、梁柱、门窗、楼梯、牌匾、金字、外檐灯笼均随外壳同步扩容，杜绝牌匾错位或悬空）
const SHOP_STRUCTURE = {
  tea: /^(一楼与二楼|临街 ·|右侧 ·|左侧 ·|朝院 ·|主楼|二楼挑廊|储茶棚 · 柱架|炒茶棚 · 柱架|山墙|正脊|连续石台基|院墙|院门|青石地坪|后堂门|后门|匾额|京華茶樓牌匾|布幌)/,
  silk: /^(下檐|中央大屋顶|中檐|全部立面|双跑木阶|右翼顶|回廊|地面及楼梯开口|外檐|室内露明梁|左翼顶|楼梯井护栏|正匾|正脊|瑞福祥|门窗|青石台基|后门|侧门|前廊花灯与店招|店内门额|店前旗幡)/,
  arms: /^(正门|侧门|后堂门|后堂敞开|后门|前檐|后檐|主厂房|附房(?!内炉)|西廊|院墙|院门|边墙|山墙|屋|正脊|垂脊|檐|柱|梁|墙|前立面|后立面|石台|铺地|石板|地面|入口石|院落与街巷|天窗|主匾|联匾|抱柱联匾|承檐木柱|粗凿石柱础|街面墙|东山墙|西山墙|东山花|西山花|山花|山面|门框|通长檐枋|室内横向系梁|后墙下层|后墙上层|东北角料棚|储料棚|后院料棚|通风天窗|短向天窗|长向天窗|外挑砖烟囱|院落后墙|院落纵墙|错缝青石板|石隙浅积水|作坊石记|题记|告示|神机天工坊|运送门|工坊_屋梁吊装滑轮)/,
  porcelain: /屋面|屋顶|筒瓦|板瓦|墙(?!博古)|立面|楼板|铺地|整座地台|台基|墙基|台阶|踏步|门槛|门框|门扇|门洞|木梯|栏杆|檐|脊|斗栱|露柱|隔断柱|隔断顶梁|窗槛|格扇|窗裙|山墙窗|长窗|高窗|栏窗|披水|博风|主楼悬山|店门|木柱|天井石地|柱础|柱头|侧门|后门|横枋|匾|题字|金字/,
  foreign: /墙(?!上卷轴|旁水罐|木柄工具|脚细草)|立面|地面|地板|铺石|青石前坪|青石步道|台明|基座内芯|踏道|石阶|门槛|门框|板门|门立框|格扇|格窗|木柱|明椽|额枋|坡搭接|坡灰|坡瓦|垂花雀替|庑|脊|屋面|瓦盖|瓦当|竹架斜撑|工坊竹架|工坊篷布横桁|布棚麻绳扎结|布棚曲面|布横桁|棚布|敞开木门|前檐|后檐|叠涩斗栱|檐角|匾额|泰西格物|双门铜环|后门额|篷布系绳|灯笼|花木枝冠|金秋枝冠/,
  street: /^(01_|02_|03_|05_|06_|04_(?!售|量|柜)|12_墙脚|12_石灰|20_|21_|24_|22_雕花雀替|25_.*招牌|26_山墙雕花窗|26_糕坊花灯|27_八角描金丝灯|34_.*花窗|07_吊链|07_灯|07_纸灯|08_钱庄格扇|08_钱庄门板|09_钱庄铜钱徽饰|09_铜钱徽饰|09_徽饰字|09_遮雨廊|09_廊顶瓦|10_后灶|10_灶|10_烟囱|10_烟道|11_.*匾额|11_匾额|11_微皱|11_招幌|11_.*幌系绳|11_灯笼|11_皮纸灯|侧门|后门|台阶)|(?:匾字|布幌|_金字|_金字招牌|_描金招牌)$/,
  plaza: /^(主立柱|仰铺板瓦|侧栏槛|侧梁|卷云瓦当|台基|后墙|后门|垂脊|外挑棚梁|山墙|山花|支棚|整石台基|曲面望板|柱础|柱脚|格窗|棚外|棚柱|棚缘|棚布|沿街扇形垂檐|侧柱绢布|彩绸金绲边|椽头|槅扇|横梁|檐|正脊|瓦当|立柱|背窗|背面|脊兽|逐片筒瓦|翘角|雕花斗座|青石铺地|侧门|台阶|匾额|黑漆匾额|招牌木悬臂|挑灯木架|茶字布幌|茶幌横杆|灯笼铺$|百货铺$|绣织铺$|茶饮铺$|茶$)/
};

const SHOP_DOOR_ASSEMBLY = /^(开启门扇轴|门前台阶踏步|茶楼后门敞开木扇|广场铺后门木扇|后门开启花格扇|后堂门框立柱|后堂门框横楣|后堂敞开木门|侧门木框立柱|侧门木框横楣|侧门敞开木扇)$/;

// 将单网格中烘焙了多个物理分离家具（如左右两侧书架、多组茶座/染缸/方凳）的 BufferGeometry 拆分为独立几何岛，
// 确保每件家具保持自身原始尺寸，而彼此之间的过道间距随建筑外壳扩容等比拉开
function splitDisconnectedFurnishingMesh(mesh) {
  const geom = mesh.geometry;
  if (!geom || !geom.attributes || !geom.attributes.position) return [mesh];
  const pos = geom.attributes.position;
  if (pos.isInterleavedBufferAttribute) return [mesh];
  const idx = geom.index;
  const vCount = idx ? idx.count : pos.count;
  const triCount = Math.floor(vCount / 3);
  if (triCount < 4 || triCount > 65000) return [mesh];

  const parent = mesh.parent;
  if (!parent) return [mesh];
  mesh.updateMatrixWorld(true);
  const fullBox = new T.Box3().setFromObject(mesh);
  const spanX = fullBox.max.x - fullBox.min.x;
  const spanZ = fullBox.max.z - fullBox.min.z;
  if (Math.max(spanX, spanZ) < 2.2) return [mesh];

  const pArr = pos.array;
  const idxArr = idx ? idx.array : null;
  const uf = new Int32Array(triCount);
  for (let i = 0; i < triCount; i++) uf[i] = i;
  const find = x => { while (uf[x] !== x) { uf[x] = uf[uf[x]]; x = uf[x]; } return x; };
  const unite = (a, b) => { a = find(a); b = find(b); if (a !== b) uf[a] = b; };

  const vertMap = new Map();
  for (let t = 0; t < triCount; t++) {
    const t3 = t * 3;
    for (let k = 0; k < 3; k++) {
      const vi = idxArr ? idxArr[t3 + k] : (t3 + k);
      const o = vi * 3;
      const key = Math.round(pArr[o] * 125) + ',' + Math.round(pArr[o + 1] * 125) + ',' + Math.round(pArr[o + 2] * 125);
      const prev = vertMap.get(key);
      if (prev === undefined) vertMap.set(key, t);
      else unite(prev, t);
    }
  }

  const groups = new Map();
  for (let t = 0; t < triCount; t++) {
    const r = find(t);
    let arr = groups.get(r);
    if (!arr) { arr = []; groups.set(r, arr); }
    arr.push(t);
  }
  if (groups.size < 2 || groups.size > 220) return [mesh];

  const norm = geom.attributes.normal;
  const uv = geom.attributes.uv;
  const color = geom.attributes.color;
  const results = [];
  let gi = 0;
  groups.forEach(tris => {
    const nVerts = tris.length * 3;
    const np = new Float32Array(nVerts * 3);
    const nn = norm ? new Float32Array(nVerts * 3) : null;
    const nu = uv ? new Float32Array(nVerts * 2) : null;
    const nc = color ? new Float32Array(nVerts * color.itemSize) : null;
    let w = 0;
    for (let i = 0; i < tris.length; i++) {
      const t3 = tris[i] * 3;
      for (let k = 0; k < 3; k++, w++) {
        const vi = idxArr ? idxArr[t3 + k] : (t3 + k);
        np[w * 3] = pos.getX(vi); np[w * 3 + 1] = pos.getY(vi); np[w * 3 + 2] = pos.getZ(vi);
        if (nn) { nn[w * 3] = norm.getX(vi); nn[w * 3 + 1] = norm.getY(vi); nn[w * 3 + 2] = norm.getZ(vi); }
        if (nu) { nu[w * 2] = uv.getX(vi); nu[w * 2 + 1] = uv.getY(vi); }
        if (nc) {
          for (let c = 0; c < color.itemSize; c++) nc[w * color.itemSize + c] = color.array[vi * color.itemSize + c];
        }
      }
    }
    const ng = new T.BufferGeometry();
    ng.setAttribute('position', new T.BufferAttribute(np, 3));
    if (nn) ng.setAttribute('normal', new T.BufferAttribute(nn, 3));
    if (nu) ng.setAttribute('uv', new T.BufferAttribute(nu, 2));
    if (nc) ng.setAttribute('color', new T.BufferAttribute(nc, color.itemSize));
    ng.computeBoundingBox();
    ng.computeBoundingSphere();

    const sub = new T.Mesh(ng, mesh.material);
    sub.name = (mesh.name || 'furn') + '_isl' + (gi++);
    sub.userData = Object.assign({}, mesh.userData, { name: mesh.userData.name || mesh.name });
    sub.position.copy(mesh.position);
    sub.rotation.copy(mesh.rotation);
    sub.scale.copy(mesh.scale);
    sub.castShadow = mesh.castShadow;
    sub.receiveShadow = mesh.receiveShadow;
    parent.add(sub);
    results.push(sub);
  });
  parent.remove(mesh);
  return results;
}

// 刚性家具簇空间重排系统：
// 1. 保持每件家具及桌面展品的原始尺寸 100% 不变（通过 1/sx, 1/sy, 1/sz 逆向补偿）
// 2. 自动把桌椅与桌面器物（地球仪、书册、茶具、药罐等）聚类为同一刚体，杜绝器物漂浮或滑落
// 3. 贴墙柜架锚定于对应墙缘，独立桌椅/染缸/展台锚定于自身中心并随房间扩容拉开通道净距，彻底解决卡路问题
// 京华茶楼：后门洞口两侧的两座木柜向两侧让出过道；院中晒青竹架回到院子中部（避开院门与后门直线通道）
function relayoutTeaFurn(model) {
  model.children.forEach(g => {
    if (g.name !== 'furn-cluster') return;
    // 后墙两座陈列柜（茶壶柜 / 茶罐柜），原位于后门洞 X∈[-1.46,1.46] 正前方
    if (Math.abs(g.position.z + 3.7) < 0.2 && Math.abs(Math.abs(g.position.x) - 1.36) < 0.2) {
      g.position.x = Math.sign(g.position.x) * 2.95;
      return;
    }
    let isRack = false;
    g.traverse(m => { if (m.isMesh && ((m.userData.name || m.name || '').indexOf('三架晒青') >= 0)) isRack = true; });
    if (isRack && g.children.length > 100) g.position.x -= 0.7;
  });
}

// 泰西格物斋：两座案头书格移到书斋两侧后墙角；后墙两幅舆图向左右分开，让出后门（X∈[-0.79,0.79]）直通后院
function relayoutForeignFurn(model) {
  model.updateMatrixWorld(true);
  const hasName = (g, key) => { let hit = false; g.traverse(m => { if (m.isMesh && ((m.userData.name || m.name || '').indexOf(key) >= 0)) hit = true; }); return hit; };
  const _lo = new T.Vector3(), _hi = new T.Vector3();
  model.children.slice().forEach(g => {
    if (g.name !== 'furn-cluster') return;
    if (hasName(g, '左右案头书格')) {
      // 侧山墙内壁 |x|=6.30，后正立面内壁 z=-2.62：书格宽约 0.94、深约 0.44，留 0.1 / 0.16 空隙贴角，不穿墙
      g.position.x = Math.sign(g.position.x) * 5.73;
      g.position.z = -2.24;
    } else if (hasName(g, '墙上卷轴舆图')) {
      const sxg = g.scale.x || 1;
      g.updateMatrixWorld(true);
      g.children.forEach(c => {
        const bb = new T.Box3().setFromObject(c);
        _lo.set(bb.min.x, bb.min.y, bb.min.z); _hi.set(bb.max.x, bb.max.y, bb.max.z);
        model.worldToLocal(_lo); model.worldToLocal(_hi);
        const cx = (_lo.x + _hi.x) * 0.5;
        c.position.x += (cx < 0 ? -1.2 : 1.2) / sxg;
      });
    }
  });
}

function fitShopFurnishings(model, cfg) {
  const lay = SHOP_LAYOUT_SOLVED[cfg.id];
  if (!lay) return;
  const { sx, sy, sz } = lay;
  const structure = SHOP_STRUCTURE[cfg.id] || SHOP_STRUCTURE[cfg.kind === 'plaza' ? 'plaza' : 'street'];
  const floors = ({ tea: [0.54, 4.16], silk: [0.64, 5.04, 9.29], porcelain: [0.44, 5.31], foreign: [0.66], arms: [0.24] })[cfg.id]
    || [cfg.kind === 'plaza' ? 0.28 : /^(jiusi|mihang|shufang|ranfang)$/.test(cfg.id) ? 0.28 : 0.40];

  model.updateMatrixWorld(true);

  // 1) 统计建筑外壳边界，用于判定哪些柜架紧贴外墙/后墙
  const shellBox = new T.Box3();
  const furnRoots = [];
  for (const node of model.children.slice()) {
    if (!node.visible) continue;
    const name = node.userData.name || node.name || '';
    if (structure.test(name) || SHOP_DOOR_ASSEMBLY.test(name)) {
      shellBox.union(new T.Box3().setFromObject(node));
      continue;
    }
    if (cfg.id === 'tea' && name === '楼梯与临街茶炉柜台') {
      // 茶楼楼梯属结构（不缩），临街茶炉柜台属陈设（拆出参与刚性聚类）
      for (const mesh of node.children.slice()) {
        if (!mesh.isMesh) continue;
        const counterGeometry = splitGeomByAxis(mesh.geometry, 'x', 0, false);
        if (!counterGeometry) continue;
        const stairGeometry = splitGeomByAxis(mesh.geometry, 'x', 0, true);
        const counter = mesh.clone();
        counter.name = '临街茶炉柜台';
        counter.geometry = counterGeometry;
        model.attach(counter);
        furnRoots.push(counter);
        if (stairGeometry) mesh.geometry = stairGeometry;
        else node.remove(mesh);
      }
      continue;
    }
    furnRoots.push(node);
  }
  if (!furnRoots.length || shellBox.isEmpty()) return;

  // 2) 收集全部陈设子网格，并将包含多件分离家具的宽网格按连通分量拆分为独立个体
  const pieces = [];
  for (const root of furnRoots) {
    // 若是整组小件组合（如神机天工坊的工坊_*整体），直接作为整体或拆开其宽网格
    if (root.name && root.name.indexOf('工坊_') === 0) {
      pieces.push(root);
      continue;
    }
    const meshes = [];
    root.traverse(o => { if (o.isMesh && o.visible) meshes.push(o); });
    for (const m of meshes) {
      const subs = splitDisconnectedFurnishingMesh(m);
      for (const s of subs) pieces.push(s);
    }
  }
  if (!pieces.length) return;

  model.updateMatrixWorld(true);
  const items = pieces.map(node => {
    const box = new T.Box3().setFromObject(node);
    const floorY = floors.slice().reverse().find(y => box.min.y >= y - 0.16) ?? 0;
    const nm = node.userData.name || node.name || '';
    return {
      node, box, floorY, name: nm,
      sx: box.max.x - box.min.x, sy: box.max.y - box.min.y, sz: box.max.z - box.min.z
    };
  }).filter(it => !it.box.isEmpty());

  // 3) 3D 邻接并查集聚类：保证桌面器物/架上货品/桌腿凳腿与本体锁定为同一刚体
  const n = items.length;
  const uf = new Int32Array(n);
  for (let i = 0; i < n; i++) uf[i] = i;
  const find = x => { while (uf[x] !== x) { uf[x] = uf[uf[x]]; x = uf[x]; } return x; };
  const unite = (a, b) => { a = find(a); b = find(b); if (a !== b) uf[a] = b; };

  const EPS_XZ = 0.08, EPS_Y = 0.10;
  for (let i = 0; i < n; i++) {
    const a = items[i];
    if (a.sx > 6.5 && a.sz > 6.5) continue;
    for (let j = i + 1; j < n; j++) {
      const b = items[j];
      if (floors.length > 1 && Math.abs(a.floorY - b.floorY) > 1.8) continue;
      if (b.sx > 6.5 && b.sz > 6.5) continue;
      const xzTouch = a.box.min.x - EPS_XZ <= b.box.max.x && a.box.max.x + EPS_XZ >= b.box.min.x &&
                      a.box.min.z - EPS_XZ <= b.box.max.z && a.box.max.z + EPS_XZ >= b.box.min.z;
      if (!xzTouch) continue;
      const yTouch = a.box.min.y - EPS_Y <= b.box.max.y && a.box.max.y + EPS_Y >= b.box.min.y;
      if (yTouch) unite(i, j);
    }
  }

  const clusters = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    let c = clusters.get(r);
    if (!c) { c = { items: [], box: new T.Box3(), floorY: items[i].floorY, names: '' }; clusters.set(r, c); }
    c.items.push(items[i]);
    c.box.union(items[i].box);
    if (items[i].floorY < c.floorY) c.floorY = items[i].floorY;
    c.names += ' ' + items[i].name;
  }

  // 4) 对每个刚体簇选择合理锚点（贴墙锚墙缘、高悬锚顶缘、独立家具锚中心），并以 (1/sx, 1/sy, 1/sz) 保持原尺寸
  clusters.forEach(c => {
    const b = c.box;
    const cx = (b.min.x + b.max.x) * 0.5;
    const cz = (b.min.z + b.max.z) * 0.5;
    const nearLeft = (b.min.x - shellBox.min.x) < 1.15 && (shellBox.max.x - b.max.x) > 1.8;
    const nearRight = (shellBox.max.x - b.max.x) < 1.15 && (b.min.x - shellBox.min.x) > 1.8;
    const nearBack = (b.min.z - shellBox.min.z) < 1.15 && (shellBox.max.z - b.max.z) > 1.8;
    const nearFront = (shellBox.max.z - b.max.z) < 1.15 && (b.min.z - shellBox.min.z) > 1.8;

    let ax = nearLeft ? b.min.x : (nearRight ? b.max.x : cx);
    let az = nearBack ? b.min.z : (nearFront ? b.max.z : cz);
    const isHanging = b.min.y > c.floorY + 1.65;
    const ay = isHanging ? b.max.y : c.floorY;

    const grp = new T.Group();
    grp.name = 'furn-cluster';
    grp.position.set(ax, ay, az);
    model.add(grp);
    grp.updateMatrixWorld(true);
    for (const it of c.items) {
      grp.attach(it.node);
    }
    // 针对泰西格物斋门口挡路矮凳及紧邻主入口中央的独立矮凳：轻度让出入口通道，确保进门开阔无阻
    if (cfg.id === 'foreign' && /中堂矮凳/.test(c.names)) {
      grp.position.z -= 0.35;
      grp.position.x += 0.45;
    }
    grp.scale.set(1 / sx, 1 / sy, 1 / sz);
    if (/茶座|柜|桌|长案|凳|染缸|粮袋|博古|展台|书架|货架|工作台|炮|锻炉|铁砧|齿轮|木桶/.test(c.names)) {
      grp.traverse(mesh => { if (mesh.isMesh) mesh.userData.lowFurniture = true; });
    }
  });
  model.userData._furnClusterCount = clusters.size;
}

function shopLayout(cfg) {
  const lay = SHOP_LAYOUT_SOLVED[cfg.id];
  if (!lay) return { scale: FURNISHING_SCALE, sx: 1, sy: 1, sz: 1, x: 0, z: 0, px: 0, pz: 0, doorX: cfg.doorX || 0, doorZ: cfg.doorZ || 0 };
  return {
    scale: FURNISHING_SCALE,
    sx: lay.sx, sy: lay.sy, sz: lay.sz,
    px: lay.px, pz: lay.pz,
    doorX: lay.doorX, doorZ: lay.doorZ
  };
}

function enlargeShop(root, cfg, role) {
  const lay = SHOP_LAYOUT_SOLVED[cfg.id];
  if (!lay) return;
  if (role === 'plaque') {
    root.scale.setScalar(1.28 * FURNISHING_SCALE);
    root.position.set(lay.doorX, 0.045, lay.doorZ);
  } else if (role === 'plaza_model') {
    const base = (cfg.sc || 1) * FURNISHING_SCALE;
    root.scale.set(base * lay.sx, base * lay.sy, base * lay.sz);
    root.position.set(lay.px, -0.28 * base * lay.sy, lay.pz);
  } else if (role === 'shop_model') {
    const base = (cfg.glbScale || 1) * FURNISHING_SCALE;
    root.scale.set(base * lay.sx, base * lay.sy, base * lay.sz);
    root.position.set(lay.px, 0, lay.pz);
  } else {
    root.scale.multiplyScalar(FURNISHING_SCALE);
    root.position.set(lay.px, root.position.y, lay.pz);
  }
}
const walkableMeshes = [];
const solidWallMeshes = [];
const cameraOccluderMeshes = [];
const fadedCameraMeshes = new Map();
let solidWallBounds = null;
let camOccBounds = null;
const groundRay = new T.Raycaster();
const wallRay = new T.Raycaster();
const camRay = new T.Raycaster();
const _downDir = new T.Vector3(0, -1, 0);
const _upDir = new T.Vector3(0, 1, 0);
const _rayOrig = new T.Vector3();
const _wallDir = new T.Vector3();
const _camOrig = new T.Vector3();
const _camDir = new T.Vector3();
const _camRight = new T.Vector3();
const _camUp = new T.Vector3();
const _hitN = new T.Vector3();
const _normMat = new T.Matrix3();

// 高精度三角形 BVH 射线加速结构：零模型删减、100% 等价于 Three.js 逐三角形检测，将百万面建筑内的相机/墙体/地面射线耗时从数百毫秒降至 <1ms
(function installFastMeshRaycastBVH() {
  const LEAF_MAX = 12;
  const _origMeshRaycast = T.Mesh.prototype.raycast;
  const _sphere = new T.Sphere();
  const _invMat = new T.Matrix4();
  const _localRay = new T.Ray();
  const _hitPt = new T.Vector3();
  const _worldPt = new T.Vector3();
  const _tmpPt = new T.Vector3();
  const _vA = new T.Vector3();
  const _vB = new T.Vector3();
  const _vC = new T.Vector3();
  const _stack = new Int32Array(256);

  function buildGeometryBVH(pos, idx, triCount) {
    const pArr = (!pos.normalized && pos.array) ? pos.array : null;
    const idxArr = idx ? idx.array : null;
    const triOrder = new Uint32Array(triCount);
    const tb = new Float32Array(triCount * 6);
    const tc = new Float32Array(triCount * 3);

    for (let t = 0; t < triCount; t++) {
      triOrder[t] = t;
      const t3 = t * 3;
      const ia = idxArr ? idxArr[t3] : t3;
      const ib = idxArr ? idxArr[t3 + 1] : t3 + 1;
      const ic = idxArr ? idxArr[t3 + 2] : t3 + 2;
      let ax, ay, az, bx, by, bz, cx, cy, cz;
      if (pArr) {
        const oa = ia * 3, ob = ib * 3, oc = ic * 3;
        ax = pArr[oa]; ay = pArr[oa + 1]; az = pArr[oa + 2];
        bx = pArr[ob]; by = pArr[ob + 1]; bz = pArr[ob + 2];
        cx = pArr[oc]; cy = pArr[oc + 1]; cz = pArr[oc + 2];
      } else {
        ax = pos.getX(ia); ay = pos.getY(ia); az = pos.getZ(ia);
        bx = pos.getX(ib); by = pos.getY(ib); bz = pos.getZ(ib);
        cx = pos.getX(ic); cy = pos.getY(ic); cz = pos.getZ(ic);
      }
      const bOff = t * 6, cOff = t * 3;
      tb[bOff]     = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
      tb[bOff + 1] = ay < by ? (ay < cy ? ay : cy) : (by < cy ? by : cy);
      tb[bOff + 2] = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
      tb[bOff + 3] = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
      tb[bOff + 4] = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy);
      tb[bOff + 5] = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);
      tc[cOff]     = (ax + bx + cx) / 3;
      tc[cOff + 1] = (ay + by + cy) / 3;
      tc[cOff + 2] = (az + bz + cz) / 3;
    }

    let cap = Math.max(32, Math.ceil(triCount / 3) * 2 + 16);
    let nb = new Float32Array(cap * 6);
    let nl = new Int32Array(cap);
    let nr = new Int32Array(cap);
    let nodeCount = 0;

    function allocNode() {
      if (nodeCount >= cap) {
        cap *= 2;
        const nb2 = new Float32Array(cap * 6); nb2.set(nb); nb = nb2;
        const nl2 = new Int32Array(cap); nl2.set(nl); nl = nl2;
        const nr2 = new Int32Array(cap); nr2.set(nr); nr = nr2;
      }
      return nodeCount++;
    }

    function build(start, end, depth) {
      const ni = allocNode();
      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      let cMinX = Infinity, cMinY = Infinity, cMinZ = Infinity;
      let cMaxX = -Infinity, cMaxY = -Infinity, cMaxZ = -Infinity;

      for (let i = start; i < end; i++) {
        const t = triOrder[i];
        const bOff = t * 6, cOff = t * 3;
        if (tb[bOff]     < minX) minX = tb[bOff];
        if (tb[bOff + 1] < minY) minY = tb[bOff + 1];
        if (tb[bOff + 2] < minZ) minZ = tb[bOff + 2];
        if (tb[bOff + 3] > maxX) maxX = tb[bOff + 3];
        if (tb[bOff + 4] > maxY) maxY = tb[bOff + 4];
        if (tb[bOff + 5] > maxZ) maxZ = tb[bOff + 5];
        const cx = tc[cOff], cy = tc[cOff + 1], cz = tc[cOff + 2];
        if (cx < cMinX) cMinX = cx; if (cx > cMaxX) cMaxX = cx;
        if (cy < cMinY) cMinY = cy; if (cy > cMaxY) cMaxY = cy;
        if (cz < cMinZ) cMinZ = cz; if (cz > cMaxZ) cMaxZ = cz;
      }

      const nOff = ni * 6;
      nb[nOff] = minX; nb[nOff + 1] = minY; nb[nOff + 2] = minZ;
      nb[nOff + 3] = maxX; nb[nOff + 4] = maxY; nb[nOff + 5] = maxZ;

      const count = end - start;
      if (count <= LEAF_MAX || depth >= 44) {
        nl[ni] = start;
        nr[ni] = count;
        return ni;
      }

      const dx = cMaxX - cMinX, dy = cMaxY - cMinY, dz = cMaxZ - cMinZ;
      let axis = 0;
      if (dy > dx && dy >= dz) axis = 1;
      else if (dz > dx && dz > dy) axis = 2;

      const splitVal = axis === 0 ? (cMinX + cMaxX) * 0.5 : (axis === 1 ? (cMinY + cMaxY) * 0.5 : (cMinZ + cMaxZ) * 0.5);
      let mid = start, hi = end - 1;
      while (mid <= hi) {
        const t = triOrder[mid];
        if (tc[t * 3 + axis] < splitVal) {
          mid++;
        } else {
          triOrder[mid] = triOrder[hi];
          triOrder[hi] = t;
          hi--;
        }
      }
      if (mid <= start || mid >= end || (mid - start) * 16 < count || (end - mid) * 16 < count) {
        mid = (start + end) >> 1;
      }

      const left = build(start, mid, depth + 1);
      const right = build(mid, end, depth + 1);
      nl[ni] = left;
      nr[ni] = -right;
      return ni;
    }

    build(0, triCount, 0);
    return {
      triOrder,
      nodeBounds: nb.subarray(0, nodeCount * 6),
      nodeLeft: nl.subarray(0, nodeCount),
      nodeRight: nr.subarray(0, nodeCount),
      pArr,
      idxArr
    };
  }

  function ensureGeometryBVH(mesh) {
    const geometry = mesh && mesh.geometry;
    if (!geometry || geometry._triBvh || !geometry.attributes || !geometry.attributes.position) return;
    const pos = geometry.attributes.position;
    if (pos.isInterleavedBufferAttribute || mesh.isSkinnedMesh || Array.isArray(mesh.material) ||
        (geometry.groups && geometry.groups.length > 1) ||
        (geometry.morphAttributes && geometry.morphAttributes.position && geometry.morphAttributes.position.length)) return;
    const idx = geometry.index;
    const vertCount = idx ? idx.count : pos.count;
    const dr = geometry.drawRange;
    if (dr && (dr.start !== 0 || (dr.count !== Infinity && dr.count < vertCount))) return;
    const triCount = Math.floor(vertCount / 3);
    if (triCount <= 48) return;
    if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
    if (geometry.boundingBox === null) geometry.computeBoundingBox();
    geometry._triBvh = buildGeometryBVH(pos, idx, triCount);
  }

  // 只预热实际参与落脚、墙体和镜头检测的原始网格。
  T.__warmStreetBVH = async function () {
    let start = performance.now();
    for (const list of [walkableMeshes, solidWallMeshes, cameraOccluderMeshes]) {
      for (const { mesh } of list) {
        ensureGeometryBVH(mesh);
        if (performance.now() - start > 12) {
          await new Promise(resolve => setTimeout(resolve, 0));
          start = performance.now();
        }
      }
    }
  };

  function rayBoxTMin(nb, off, ox, oy, oz, invDx, invDy, invDz, minT, maxT) {
    let tmin = minT, tmax = maxT;
    let a = (nb[off] - ox) * invDx, b = (nb[off + 3] - ox) * invDx;
    if (a > b) { const t = a; a = b; b = t; }
    if (a > tmin) tmin = a;
    if (b < tmax) tmax = b;
    if (tmin > tmax) return Infinity;
    a = (nb[off + 1] - oy) * invDy; b = (nb[off + 4] - oy) * invDy;
    if (a > b) { const t = a; a = b; b = t; }
    if (a > tmin) tmin = a;
    if (b < tmax) tmax = b;
    if (tmin > tmax) return Infinity;
    a = (nb[off + 2] - oz) * invDz; b = (nb[off + 5] - oz) * invDz;
    if (a > b) { const t = a; a = b; b = t; }
    if (a > tmin) tmin = a;
    if (b < tmax) tmax = b;
    return tmin <= tmax ? tmin : Infinity;
  }

  T.Mesh.prototype.raycast = function (raycaster, intersects) {
    const geometry = this.geometry;
    const material = this.material;
    if (material === undefined || !geometry || !geometry.attributes || !geometry.attributes.position) return;
    const pos = geometry.attributes.position;
    if (pos.isInterleavedBufferAttribute || this.isSkinnedMesh || Array.isArray(material) ||
        (geometry.groups && geometry.groups.length > 1) ||
        (geometry.morphAttributes && geometry.morphAttributes.position && geometry.morphAttributes.position.length)) {
      return _origMeshRaycast.call(this, raycaster, intersects);
    }
    const idx = geometry.index;
    const vertCount = idx ? idx.count : pos.count;
    const dr = geometry.drawRange;
    if (dr && (dr.start !== 0 || (dr.count !== Infinity && dr.count < vertCount))) {
      return _origMeshRaycast.call(this, raycaster, intersects);
    }
    const triCount = Math.floor(vertCount / 3);
    if (triCount <= 48) {
      return _origMeshRaycast.call(this, raycaster, intersects);
    }

    if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
    _sphere.copy(geometry.boundingSphere);
    _sphere.applyMatrix4(this.matrixWorld);
    if (!raycaster.ray.intersectsSphere(_sphere)) return;

    _invMat.copy(this.matrixWorld).invert();
    _localRay.copy(raycaster.ray).applyMatrix4(_invMat);
    if (geometry.boundingBox === null) geometry.computeBoundingBox();
    if (!_localRay.intersectsBox(geometry.boundingBox)) return;

    let bvh = geometry._triBvh;
    if (!bvh) bvh = geometry._triBvh = buildGeometryBVH(pos, idx, triCount);

    let localMinT = 0, localMaxT = Infinity;
    if (raycaster.far < Infinity) {
      _tmpPt.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, raycaster.far).applyMatrix4(_invMat);
      localMaxT = _localRay.origin.distanceTo(_tmpPt) + 1e-4;
    }
    if (raycaster.near > 0) {
      _tmpPt.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, raycaster.near).applyMatrix4(_invMat);
      localMinT = Math.max(0, _localRay.origin.distanceTo(_tmpPt) - 1e-4);
    }

    const ox = _localRay.origin.x, oy = _localRay.origin.y, oz = _localRay.origin.z;
    const invDx = 1 / _localRay.direction.x, invDy = 1 / _localRay.direction.y, invDz = 1 / _localRay.direction.z;
    const { triOrder, nodeBounds, nodeLeft, nodeRight, pArr, idxArr } = bvh;
    const backfaceCulling = (material.side !== T.DoubleSide);
    const flipBackSide = (material.side === T.BackSide);

    if (rayBoxTMin(nodeBounds, 0, ox, oy, oz, invDx, invDy, invDz, localMinT, localMaxT) === Infinity) return;

    let sp = 0;
    _stack[sp++] = 0;
    while (sp > 0) {
      const ni = _stack[--sp];
      const rc = nodeRight[ni];
      if (rc > 0) {
        const start = nodeLeft[ni], end = start + rc;
        for (let i = start; i < end; i++) {
          const ti = triOrder[i];
          const t3 = ti * 3;
          const ia = idxArr ? idxArr[t3] : t3;
          const ib = idxArr ? idxArr[t3 + 1] : t3 + 1;
          const ic = idxArr ? idxArr[t3 + 2] : t3 + 2;
          if (pArr) {
            const oa = ia * 3, ob = ib * 3, oc = ic * 3;
            _vA.set(pArr[oa], pArr[oa + 1], pArr[oa + 2]);
            _vB.set(pArr[ob], pArr[ob + 1], pArr[ob + 2]);
            _vC.set(pArr[oc], pArr[oc + 1], pArr[oc + 2]);
          } else {
            _vA.fromBufferAttribute(pos, ia);
            _vB.fromBufferAttribute(pos, ib);
            _vC.fromBufferAttribute(pos, ic);
          }
          const hit = flipBackSide
            ? _localRay.intersectTriangle(_vA, _vC, _vB, true, _hitPt)
            : _localRay.intersectTriangle(_vA, _vB, _vC, backfaceCulling, _hitPt);
          if (hit !== null) {
            _worldPt.copy(_hitPt).applyMatrix4(this.matrixWorld);
            const dist = raycaster.ray.origin.distanceTo(_worldPt);
            if (dist >= raycaster.near && dist <= raycaster.far) {
              const normal = new T.Vector3();
              T.Triangle.getNormal(_vA, _vB, _vC, normal);
              intersects.push({
                distance: dist,
                point: _worldPt.clone(),
                face: { a: ia, b: ib, c: ic, normal: normal, materialIndex: 0 },
                faceIndex: ti,
                object: this
              });
            }
          }
        }
      } else {
        const left = nodeLeft[ni], right = -rc;
        const tl = rayBoxTMin(nodeBounds, left * 6, ox, oy, oz, invDx, invDy, invDz, localMinT, localMaxT);
        const tr = rayBoxTMin(nodeBounds, right * 6, ox, oy, oz, invDx, invDy, invDz, localMinT, localMaxT);
        if (tl !== Infinity && tr !== Infinity) {
          if (tl <= tr) { _stack[sp++] = right; _stack[sp++] = left; }
          else { _stack[sp++] = left; _stack[sp++] = right; }
        } else if (tl !== Infinity) {
          _stack[sp++] = left;
        } else if (tr !== Infinity) {
          _stack[sp++] = right;
        }
      }
    }
  };
})();
// 洛克王国式固定比例防穿模第三人称跟随相机参数（禁止滚轮缩放，支持大幅仰视观赏上元灯楼全景）
const FIXED_CAM_DIST = 6.80;
const PLAYER_HEIGHT = 3.45;
const WALKER_HEIGHT = 3.28;
const PEONY_WALKER_HEIGHT = 2.88;
const ORIGINAL_PLAYER_HEIGHT = 2.20;
let playerHeight = PLAYER_HEIGHT;
const MIN_CAM_DIST = 1.25;
const DEFAULT_CAM_PITCH = 0.28;
let yaw = 0, yawTarget = 0, pitch = DEFAULT_CAM_PITCH, pitchTarget = DEFAULT_CAM_PITCH;
let activeCamDist = FIXED_CAM_DIST;
let camMode = 'roam';
const camLookCur = new T.Vector3(0, 1.35, -34.0);
let lastTime = 0, camBob = 0;
const keys = { W:false, A:false, S:false, D:false };
let joyX = 0, joyY = 0, turnL = false, turnR = false;
const vel = new T.Vector3();
const hitMeshes = [], hitSpots = [], walkers = [], doorRings = [], groundPlaques = [];
let nearby = null, autoTarget = null;
const SPEED = 5.6, ACCEL = 12, DRAG = 11;
const gaits = {
  walk: { speed: 1, stride: .32, cadence: 9, lift: .028 },
  brisk: { speed: 1.52, stride: .54, cadence: 12, lift: .052 },
  hop: { speed: 1.12, stride: .39, cadence: 7, lift: .25 }
};
let gait = 'walk', stepPhase = 0;

function selectGait(mode) {
  gait = mode;
  document.querySelectorAll('[data-gait]').forEach(button => {
    const active = button.dataset.gait === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

// The GLB stores each sleeve, finger, trouser and shoe detail under one unscaled parent.
function buildLimbPivots(model) {
  const limbs = [];
  const parts = [];
  model.traverse(node => {
    const name = node.userData.name || '';
    if (/^(Bell sleeve|Cuff hand-bound|Palm |Relaxed finger|Thumb |Wine-red inner cuff|Wrist )/.test(name)) parts.push([node, 'arm']);
    if (/^(Gathered trousers|Layered leather outsole|Soft round-toed boot|Boot stitched vamp|Boot toggle)/.test(name)) parts.push([node, 'leg']);
  });
  for (const [part, kind] of parts) {
    const center = new T.Box3().setFromObject(part).getCenter(new T.Vector3());
    const parent = part.parent;
    const side = Math.sign(parent.worldToLocal(center).x);
    let limb = limbs.find(item => item.kind === kind && item.side === side && item.pivot.parent === parent);
    if (!limb) {
      const pivot = new T.Group();
      if (kind === 'arm') pivot.position.set(.29 * side, 2.04, 0);
      else pivot.position.set(.23 * side, .83, 0);
      parent.add(pivot);
      limb = { pivot, kind, side };
      limbs.push(limb);
    }
    limb.pivot.attach(part);
  }
  return limbs;
}

function buildBambooWalkerLimbs(model) {
  const limbs = [];
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse(node => {
    const name = node.userData.name || node.name || '';
    const kind = /^(Hand \||Sleeve \||Sleeve bamboo \||Wrist \| embroidered cuff)/.test(name) ? 'arm'
      : /^(Boot \|)/.test(name) ? 'leg' : null;
    if (kind && node.isMesh) parts.push({ node, kind });
  });
  for (const { node, kind } of parts) {
    const parent = node.parent;
    const center = new T.Box3().setFromObject(node).getCenter(new T.Vector3());
    const side = Math.sign(parent.worldToLocal(center).x) || 1;
    let limb = limbs.find(item => item.kind === kind && item.side === side && item.pivot.parent === parent);
    if (!limb) {
      const pivot = new T.Group();
      pivot.position.set(side * (kind === 'leg' ? .35 : .72), kind === 'leg' ? 1.0 : 2.8, 0);
      parent.add(pivot);
      limb = { pivot, kind, side };
      limbs.push(limb);
    }
    limb.pivot.attach(node);
  }
  return limbs;
}

function buildApricotWalkerLimbs(model) {
  const limbs = [];
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse(node => {
    const name = node.userData.name || node.name || '';
    const kind = /^(宽袖_|袖口金色滚边|青绿袖里|手腕|手掌|手指_|拇指)/.test(name) ? 'arm'
      : /^(鞋底|绣鞋_|鞋头绣花瓣|鞋头花心)/.test(name) ? 'leg' : null;
    if (kind && node.isMesh) parts.push({ node, kind });
  });
  for (const { node, kind } of parts) {
    const parent = node.parent;
    const center = new T.Box3().setFromObject(node).getCenter(new T.Vector3());
    const side = Math.sign(parent.worldToLocal(center).x) || 1;
    let limb = limbs.find(item => item.kind === kind && item.side === side && item.pivot.parent === parent);
    if (!limb) {
      const pivot = new T.Group();
      pivot.position.set(side * (kind === 'leg' ? .14 : .38), kind === 'leg' ? .27 : .90, 0);
      parent.add(pivot);
      limb = { pivot, kind, side };
      limbs.push(limb);
    }
    limb.pivot.attach(node);
  }
  return limbs;
}

function buildYouthWalkerLimbs(model) {
  const limbs = [];
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse(node => {
    const name = node.userData.name || node.name || '';
    const kind = /^Youth(Sleeve|Cuff)/.test(name) ? 'arm'
      : /^Youth(Shoe|Sole)/.test(name) ? 'leg' : null;
    if (kind && node.isMesh) parts.push({ node, kind, side: name.includes('L') ? -1 : 1 });
  });
  for (const { node, kind, side } of parts) {
    const parent = node.parent;
    let limb = limbs.find(item => item.kind === kind && item.side === side && item.pivot.parent === parent);
    if (!limb) {
      const pivot = new T.Group();
      pivot.position.set(side * (kind === 'leg' ? .13 : .18), kind === 'leg' ? .30 : 1.08, 0);
      parent.add(pivot);
      limb = { pivot, kind, side };
      limbs.push(limb);
    }
    limb.pivot.attach(node);
  }
  return limbs;
}

function buildZhuyueWalkerLimbs(model) {
  const limbs = [];
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse(node => {
    const name = node.userData.name || node.name || '';
    const kind = /^(宽大袖身|小手指|小手掌|袖上竹纹|袖口 \||袖身 \|)/.test(name) ? 'arm'
      : /^(米白圆头布鞋|布鞋 \||鞋底 )/.test(name) ? 'leg' : null;
    if (kind && node.isMesh) parts.push({ node, kind });
  });
  for (const { node, kind } of parts) {
    const parent = node.parent;
    const center = new T.Box3().setFromObject(node).getCenter(new T.Vector3());
    const side = Math.sign(parent.worldToLocal(center).x) || 1;
    let limb = limbs.find(item => item.kind === kind && item.side === side && item.pivot.parent === parent);
    if (!limb) {
      const pivot = new T.Group();
      pivot.position.set(side * (kind === 'leg' ? .39 : 1.1), kind === 'leg' ? .85 : 3.5, 0);
      parent.add(pivot);
      limb = { pivot, kind, side };
      limbs.push(limb);
    }
    limb.pivot.attach(node);
  }
  return limbs;
}

function buildQingzhiWalkerLimbs(model) {
  const limbs = [];
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse(node => {
    const name = node.userData.name || node.name || '';
    const kind = /^(小拇外展拇指|广袖开口玉白包边|手臂|柔软小手掌|独立手指|白纱内袖肩部|纱袖|肩袖花扣|透明广袖)/.test(name) ? 'arm'
      : /^(平底绣鞋|浅金鞋底|鞋口滚边|鞋面白花|鞋面金枝)/.test(name) ? 'leg' : null;
    if (kind && node.isMesh) parts.push({ node, kind });
  });
  for (const { node, kind } of parts) {
    const parent = node.parent;
    const center = new T.Box3().setFromObject(node).getCenter(new T.Vector3());
    const side = Math.sign(parent.worldToLocal(center).x) || 1;
    let limb = limbs.find(item => item.kind === kind && item.side === side && item.pivot.parent === parent);
    if (!limb) {
      const pivot = new T.Group();
      pivot.position.set(side * (kind === 'leg' ? .4 : .9), kind === 'leg' ? 1.0 : 5.7, 0);
      parent.add(pivot);
      limb = { pivot, kind, side };
      limbs.push(limb);
    }
    limb.pivot.attach(node);
  }
  return limbs;
}

function buildRedRobeWalkerLimbs(model) {
  const limbs = [];
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse(node => {
    const name = node.userData.name || node.name || '';
    const kind = /^(分明小手指|圆润小手掌|宽袖口白滚边|护腕银纹|护腕银边|深棕护腕|玉白宽袖|红色上袖|袖上柔软折线)/.test(name) ? 'arm'
      : /^(圆头深棕布靴|棕靴鞋底|靴筒|鞋底缝边|鞋面细缝)/.test(name) ? 'leg' : null;
    if (kind && node.isMesh) parts.push({ node, kind });
  });
  for (const { node, kind } of parts) {
    const parent = node.parent;
    const center = new T.Box3().setFromObject(node).getCenter(new T.Vector3());
    const side = Math.sign(parent.worldToLocal(center).x) || 1;
    let limb = limbs.find(item => item.kind === kind && item.side === side && item.pivot.parent === parent);
    if (!limb) {
      const pivot = new T.Group();
      pivot.position.set(side * (kind === 'leg' ? .4 : 1.0), kind === 'leg' ? .8 : 3.5, 0);
      parent.add(pivot);
      limb = { pivot, kind, side };
      limbs.push(limb);
    }
    limb.pivot.attach(node);
  }
  return limbs;
}

function buildBlueRobeWalkerLimbs(model) {
  const limbs = [];
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse(node => {
    const name = node.userData.name || node.name || '';
    const kind = /^(宽袖 \||小手指|小手掌|袖口 \||袖身 \|)/.test(name) ? 'arm'
      : /^(短布靴 \|)/.test(name) ? 'leg' : null;
    if (kind && node.isMesh) parts.push({ node, kind });
  });
  for (const { node, kind } of parts) {
    const parent = node.parent;
    const center = new T.Box3().setFromObject(node).getCenter(new T.Vector3());
    const side = Math.sign(parent.worldToLocal(center).x) || 1;
    let limb = limbs.find(item => item.kind === kind && item.side === side && item.pivot.parent === parent);
    if (!limb) {
      const pivot = new T.Group();
      pivot.position.set(side * (kind === 'leg' ? .42 : 1.1), kind === 'leg' ? .85 : 3.5, 0);
      parent.add(pivot);
      limb = { pivot, kind, side };
      limbs.push(limb);
    }
    limb.pivot.attach(node);
  }
  return limbs;
}

function buildLavenderWalkerLimbs(model) {
  const limbs = [];
  model.updateMatrixWorld(true);
  const parts = [];
  model.traverse(node => {
    const name = node.userData.name || node.name || '';
    const kind = /^(大袖 \||宽袖紫滚边|宽袖银白缝边|自然下垂小手指|小拇指|柔软小掌|袖上丝绸软褶|袖上枝叶)/.test(name) ? 'arm'
      : /^(圆头浅紫绣鞋|绣鞋鞋底|绣鞋鞋面紫边|鞋跟|鞋面绣花叶|鞋面绣花心)/.test(name) ? 'leg' : null;
    if (kind && node.isMesh) parts.push({ node, kind });
  });
  for (const { node, kind } of parts) {
    const parent = node.parent;
    const center = new T.Box3().setFromObject(node).getCenter(new T.Vector3());
    const side = Math.sign(parent.worldToLocal(center).x) || 1;
    let limb = limbs.find(item => item.kind === kind && item.side === side && item.pivot.parent === parent);
    if (!limb) {
      const pivot = new T.Group();
      pivot.position.set(side * (kind === 'leg' ? .36 : .9), kind === 'leg' ? .8 : 3.5, 0);
      parent.add(pivot);
      limb = { pivot, kind, side };
      limbs.push(limb);
    }
    limb.pivot.attach(node);
  }
  return limbs;
}

// Quantize only the light-space X/Y translation so a stationary roof keeps the same shadow texels.
const shadowOrigin = new T.Vector3();
const lightAxis = new T.Vector3(), shadowRight = new T.Vector3(), shadowUp = new T.Vector3();
function followSun(offset) {
  const target = sunLight.target.position.copy(player.position);
  lightAxis.fromArray(offset).normalize();
  shadowRight.crossVectors(sunLight.up, lightAxis).normalize();
  shadowUp.crossVectors(lightAxis, shadowRight);
  const frustum = sunLight.shadow.camera;
  const texel = (frustum.right - frustum.left) / sunLight.shadow.mapSize.x;
  for (const axis of [shadowRight, shadowUp]) {
    const coordinate = target.dot(axis);
    target.addScaledVector(axis, Math.round(coordinate / texel) * texel - coordinate);
  }
  sunLight.position.fromArray(offset).add(target);
}
const YAW_LIMIT = .60;

function clearKeys() { keys.W = keys.A = keys.S = keys.D = false; joyX = 0; joyY = 0; turnL = false; turnR = false; vel.set(0, 0, 0); }

function makeTex(w, h, draw, repX, repY) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  if (repX) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repX, repY || repX); }
  if (T.sRGBEncoding) t.encoding = T.sRGBEncoding;
  return t;
}
function shade(hex, d) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + d, 0, 255), g = clamp(((n >> 8) & 255) + d, 0, 255), b = clamp((n & 255) + d, 0, 255);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

const texStone = makeTex(256, 256, (c, w, h) => {
  c.fillStyle = '#9c978c'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 5000; i++) {
    c.fillStyle = 'rgba(60,55,45,' + (Math.random() * .12) + ')';
    c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  c.strokeStyle = 'rgba(60,54,44,.55)'; c.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    const y = row * 64; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
    const off = row % 2 ? 32 : 0;
    for (let x = off; x < w; x += 64) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 64); c.stroke(); }
  }
  c.strokeStyle = 'rgba(255,250,235,.16)'; c.lineWidth = 1;
  for (let row = 0; row < 4; row++) { const y = row * 64 + 4; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
}, 10, 16);

const texTile = makeTex(128, 128, (c, w, h) => {
  c.fillStyle = '#4d5654'; c.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) {
    c.strokeStyle = 'rgba(20,26,26,.55)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
    c.strokeStyle = 'rgba(170,182,175,.22)'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x + 5, 0); c.lineTo(x + 5, h); c.stroke();
  }
  c.strokeStyle = 'rgba(24,30,30,.5)'; c.lineWidth = 3;
  for (let y = 0; y < h; y += 26) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
}, 5, 2);

const texLattice = makeTex(128, 128, (c, w, h) => {
  c.fillStyle = '#e8d9b6'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#6d4b30'; c.fillRect(0, 0, w, 8); c.fillRect(0, h - 8, w, 8);
  c.fillRect(0, 0, 8, h); c.fillRect(w - 8, 0, 8, h);
  c.strokeStyle = '#7a5334'; c.lineWidth = 5;
  for (let i = 1; i < 4; i++) { const v = i * 32; c.beginPath(); c.moveTo(v, 0); c.lineTo(v, h); c.moveTo(0, v); c.lineTo(w, v); c.stroke(); }
  c.strokeStyle = 'rgba(255,240,205,.35)'; c.lineWidth = 1;
  for (let i = 1; i < 4; i++) { const v = i * 32 + 3; c.beginPath(); c.moveTo(v, 0); c.lineTo(v, h); c.stroke(); }
});

// 接触阴影：让角色与建筑"压"在地面上，而不是浮着
const texShadow = makeTex(128, 128, (c, w, h) => {
  const g = c.createRadialGradient(w / 2, h / 2, 3, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(26,18,12,.58)');
  g.addColorStop(.48, 'rgba(26,18,12,.30)');
  g.addColorStop(1, 'rgba(26,18,12,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
});
function groundShadow(parent, x, z, w, d, opacity) {
  const m = new T.Mesh(new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({ map: texShadow, transparent: true, opacity: opacity || 1, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, .025, z); (parent || scene).add(m);
  m.userData.skipTimeTint = true;
  return m;
}

function makeBanner(text, color) {
  return makeTex(160, 420, (c, w, h) => {
    c.fillStyle = '#e8d6ae'; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(150,110,60,.16)';
    for (let i = 0; i < 700; i++) c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    c.strokeStyle = color; c.lineWidth = 9; c.strokeRect(9, 9, w - 18, h - 18);
    c.strokeStyle = 'rgba(90,60,35,.5)'; c.lineWidth = 3; c.strokeRect(18, 18, w - 36, h - 36);
    c.fillStyle = '#3a2a1c'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const size = text.length > 2 ? 58 : 76;
    c.font = 'bold ' + size + 'px "Songti SC","SimSun",serif';
    const chars = text.split('');
    const step = Math.min(100, (h - 90) / chars.length);
    const start = h / 2 - (chars.length - 1) * step / 2;
    chars.forEach((ch, i) => c.fillText(ch, w / 2, start + i * step));
    c.fillStyle = color; c.fillRect(0, h - 26, w, 26);
  });
}
function makePlaque(text) {
  return makeTex(420, 130, (c, w, h) => {
    c.fillStyle = '#513522'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#c39a52'; c.lineWidth = 6; c.strokeRect(9, 9, w - 18, h - 18);
    c.fillStyle = '#e7c886'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 68px "Songti SC","SimSun",serif';
    c.fillText(text, w / 2, h / 2 + 3);
  });
}

const M = {};
function mat(color, opts) { return new T.MeshLambertMaterial(Object.assign({ color: color }, opts || {})); }
function box(w, h, d, material, x, y, z, parent) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
  m.position.set(x || 0, y || 0, z || 0); (parent || scene).add(m); return m;
}

function makePerson(coat, withLegs) {
  const g = new T.Group();
  g.scale.setScalar(1.22);
  const skin = mat('#e3bb92'), dark = mat('#2c2622'), cloth = mat(coat), belt = mat(shade(coat, -35));
  const body = new T.Mesh(new T.CylinderGeometry(.31, .43, 1.05, 9), cloth); body.position.y = 1.14; g.add(body);
  const head = new T.Mesh(new T.SphereGeometry(.235, 12, 9), skin); head.position.y = 1.9; g.add(head);
  const bun = new T.Mesh(new T.SphereGeometry(.12, 8, 7), dark); bun.position.set(0, 2.1, -.04); g.add(bun);
  const sash = new T.Mesh(new T.CylinderGeometry(.36, .36, .1, 9), belt); sash.position.y = .82; g.add(sash);
  const armL = new T.Mesh(new T.CylinderGeometry(.09, .1, .72, 6), cloth); armL.position.set(-.4, 1.25, 0); armL.rotation.z = .22; g.add(armL);
  const armR = new T.Mesh(new T.CylinderGeometry(.09, .1, .72, 6), cloth); armR.position.set(.4, 1.25, 0); armR.rotation.z = -.22; g.add(armR);
  const legs = [];
  [-.15, .15].forEach(dx => {
    const leg = new T.Mesh(new T.CylinderGeometry(.1, .11, .68, 6), mat('#3b3a36'));
    leg.position.set(dx, .36, 0); g.add(leg); legs.push(leg);
  });
  if (withLegs) g.userData.legs = legs;
  return g;
}

// 店铺门口地面可点击交互标牌（平贴街面门口，暖米白与桐油木边框呼应街景）
function makeGroundPlaqueTex(cfg, isDone) {
  return makeTex(512, 224, (c, w, h) => {
    const isCore = !!cfg.core;
    c.fillStyle = isCore ? '#f4ead4' : '#efe7d6';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(90,72,52,.06)';
    for (let i = 0; i < 650; i++) c.fillRect(Math.random() * w, Math.random() * h, 3, 2);
    const borderCol = isDone ? '#4f7a6c' : (isCore ? '#9e3b32' : '#8a5a3a');
    const goldCol = isCore ? '#c89b4b' : '#bfa06a';
    c.strokeStyle = borderCol; c.lineWidth = 10; c.strokeRect(8, 8, w - 16, h - 16);
    c.strokeStyle = goldCol; c.lineWidth = 3; c.strokeRect(20, 20, w - 40, h - 40);
    c.fillStyle = borderCol;
    [[20, 20], [w - 32, 20], [20, h - 32], [w - 32, h - 32]].forEach(([x, y]) => c.fillRect(x, y, 12, 12));
    c.fillStyle = '#2b2219';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const fontSize = cfg.name.length >= 5 ? 52 : (cfg.name.length >= 4 ? 58 : 66);
    c.font = 'bold ' + fontSize + 'px "Songti SC","SimSun",serif';
    c.fillText(cfg.name, w / 2, 86);
    const pillW = 310, pillH = 48, px = (w - pillW) / 2, py = 144;
    c.fillStyle = isDone ? '#4b7367' : (isCore ? '#9a382f' : '#7d5034');
    c.fillRect(px, py, pillW, pillH);
    c.strokeStyle = isCore ? '#f0cf8a' : '#e6cea0'; c.lineWidth = 2; c.strokeRect(px + 2, py + 2, pillW - 4, pillH - 4);
    c.fillStyle = '#fff7e6';
    c.font = 'bold 24px "PingFang SC","Microsoft YaHei",sans-serif';
    const label = isDone ? '✓ 已探索 · 再次进入 ▸' : (isCore ? '点击进入主线交互 ▸' : '点击进店探索 ▸');
    c.fillText(label, w / 2, py + pillH / 2 + 1);
  });
}
function addDoorGroundPlaque(cfg, doorX, doorZ, faceRotY) {
  const grp = new T.Group();
  grp.position.set(doorX, 0.045, doorZ);
  grp.rotation.y = faceRotY;
  grp.scale.setScalar(1.28);
  if (cfg.kind !== 'gate') enlargeShop(grp, cfg, 'plaque');
  scene.add(grp);
  const rim = new T.Mesh(
    new T.PlaneGeometry(2.30, 1.08),
    new T.MeshBasicMaterial({ color: cfg.core ? 0xd9af62 : 0xc6a978, transparent: true, opacity: 0.72, depthWrite: false })
  );
  rim.material.userData._groundPlaque = true;
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = -0.004;
  grp.add(rim);
  // 地面标牌主体
  const plaqueMat = new T.MeshBasicMaterial({ map: makeGroundPlaqueTex(cfg, false), polygonOffset: true, polygonOffsetFactor: -2 });
  plaqueMat.userData._groundPlaque = true;
  const plaque = new T.Mesh(new T.PlaneGeometry(2.14, 0.94), plaqueMat);
  plaque.rotation.x = -Math.PI / 2;
  plaque.userData.shopId = cfg.id;
  grp.add(plaque);
  // 地面标牌点击碰撞盒（点标牌或门口区域均可触发进店）
  const hit = new T.Mesh(
    new T.BoxGeometry(2.35, 1.15, 1.35),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hit.position.set(0, 0.55, 0);
  hit.userData.shopId = cfg.id;
  hit.userData.skipTimeTint = true;
  grp.add(hit);
  hitMeshes.push(hit);
  // 主线店铺保留门口地面引导圈，围绕标牌外沿
  if (cfg.core) {
    const ring = new T.Mesh(new T.RingGeometry(1.35, 1.68, 32),
      new T.MeshBasicMaterial({ color: 0xf2cf8a, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(0, -0.006, 0); ring.userData.skipTimeTint = true; grp.add(ring);
    doorRings.push({ id: cfg.id, mesh: ring });
  }
  const spot = { id: cfg.id, name: cfg.name, core: !!cfg.core, pos: grp.position.clone().setY(0.06) };
  hitSpots.push(spot);
  groundPlaques.push({ id: cfg.id, cfg, mat: plaqueMat, rim, grp });
  return spot;
}

function addLantern(g, x, y, z) {
  const red = new T.MeshBasicMaterial({ color: 0xc7472f });
  const l = new T.Mesh(new T.SphereGeometry(.32, 12, 9), red);
  l.scale.set(1, 1.25, 1); l.position.set(x, y, z); g.add(l);
  const cap = new T.Mesh(new T.CylinderGeometry(.12, .12, .08, 8), mat('#c8a155'));
  cap.position.set(x, y + .42, z); g.add(cap);
  const tassel = new T.Mesh(new T.CylinderGeometry(.02, .02, .3, 5), mat('#d8b052'));
  tassel.position.set(x, y - .52, z); g.add(tassel);
  const halo = new T.Mesh(new T.SphereGeometry(.62, 10, 8), new T.MeshBasicMaterial({ color: 0xffb45e, transparent: true, opacity: .12, depthWrite: false }));
  halo.position.copy(l.position); g.add(halo);
}

function addProps(g, kind) {
  const wood = mat('#6b4a2f'), iron = mat('#5f6466'), white = mat('#eeeade'), blue = mat('#3f6091');
  if (kind === 'tea') {
    const stove = new T.Mesh(new T.CylinderGeometry(.5, .55, .6, 10), mat('#6a4836')); stove.position.set(-3.6, .3, 1.7); g.add(stove);
    const pot = new T.Mesh(new T.SphereGeometry(.38, 12, 9), mat('#8d5a3c')); pot.scale.y = .8; pot.position.set(-3.6, .92, 1.7); g.add(pot);
    for (let i = 0; i < 4; i++) {
      const steam = new T.Mesh(new T.SphereGeometry(.22 + i * .09, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .13 - i * .03, depthWrite: false }));
      steam.position.set(-3.6 + i * .08, 1.35 + i * .38, 1.7); g.add(steam);
    }
    box(1.1, .12, 1.1, wood, -3.6, .78, -1.9, g);
    for (let i = -1; i <= 1; i++) box(.08, .72, .08, wood, -4.05 + i * .45, .38, -1.9 + .45, g);
    [0, 1, 2].forEach(i => { const cup = new T.Mesh(new T.CylinderGeometry(.14, .1, .16, 9), white); cup.position.set(-3.95 + i * .36, .92, -1.9); g.add(cup); });
  } else if (kind === 'silk') {
    const cols = ['#a83b41', '#c99a3f', '#3f6f68', '#6a4a7f', '#d8c07a'];
    cols.forEach((col, i) => {
      const roll = new T.Mesh(new T.CylinderGeometry(.28, .28, 1.5, 12), mat(col));
      roll.rotation.z = Math.PI / 2; roll.position.set(-3.7, .42 + (i % 2) * .58, -2.1 + i * 1.05); g.add(roll);
    });
  } else if (kind === 'arms') {
    for (let i = 0; i < 3; i++) {
      const tube = new T.Mesh(new T.CylinderGeometry(.075, .09, 1.9, 8), iron);
      tube.rotation.z = 1.15; tube.rotation.x = .1 * i; tube.position.set(-3.7, 1.1, -2.1 + i * 1.25); g.add(tube);
      const stock = new T.Mesh(new T.BoxGeometry(.14, .14, .75), wood);
      stock.position.set(-4.35, .65, -2.1 + i * 1.25); stock.rotation.z = .25; g.add(stock);
    }
    const cannon = new T.Mesh(new T.CylinderGeometry(.28, .34, 1.8, 12), iron);
    cannon.rotation.z = Math.PI / 2; cannon.position.set(-3.5, .55, 2.6); g.add(cannon);
  } else if (kind === 'porcelain') {
    [-2.2, -.8, .6, 2].forEach((z, i) => {
      const vase = new T.Mesh(new T.LatheGeometry([
        new T.Vector2(.02, 0), new T.Vector2(.22, .05), new T.Vector2(.3, .3),
        new T.Vector2(.26, .62), new T.Vector2(.14, .85), new T.Vector2(.18, 1.0)
      ], 12), white);
      vase.position.set(-3.7, .02, z); g.add(vase);
      const band = new T.Mesh(new T.CylinderGeometry(.305, .305, .22, 12, 1, true), blue);
      band.position.set(-3.7, .38, z); g.add(band);
      if (i % 2 === 0) { const bowl = new T.Mesh(new T.CylinderGeometry(.2, .12, .16, 12), white); bowl.position.set(-3.7, .1, z + .45); g.add(bowl); }
    });
  } else if (kind === 'foreign') {
    const globe = new T.Mesh(new T.SphereGeometry(.48, 14, 11), mat('#5d8a86')); globe.position.set(-3.7, 1.05, -1.6); g.add(globe);
    const stand = new T.Mesh(new T.CylinderGeometry(.06, .28, .7, 8), wood); stand.position.set(-3.7, .4, -1.6); g.add(stand);
    const ring = new T.Mesh(new T.TorusGeometry(.52, .035, 6, 20), mat('#c39a52')); ring.position.copy(globe.position); ring.rotation.x = .4; g.add(ring);
    box(1.5, .8, .06, mat('#e3d3ae'), -3.7, 1.5, 1.5, g);
    const clock = new T.Mesh(new T.CylinderGeometry(.28, .28, .12, 14), mat('#c39a52'));
    clock.rotation.x = Math.PI / 2; clock.position.set(-3.7, 1.6, 1.42); g.add(clock);
  }
}

/* 单栋木构店铺：本地坐标门朝 -x，由外部旋转决定朝街心 */
function makeBuilding(cfg, interactive) {
  const g = new T.Group();
  const side = cfg.side === 'L' ? -1 : 1;
  g.position.set(side * 14.85, 0, cfg.z);
  g.rotation.y = side === -1 ? Math.PI : 0;
  g.scale.setScalar(WORLD_SCALE);
  scene.add(g);

  const p = cfg.palette || { wall: '#ded0b2', wood: '#7a5437', accent: '#8f4a34', deep: '#463426' };
  const wall = mat(p.wall), wood = mat(p.wood), deep = mat(p.deep);
  const tile = new T.MeshLambertMaterial({ color: 0xc3ccc4, map: texTile, side: T.DoubleSide, emissive: 0x46504b });
  const accent = mat(p.accent);

  box(6.4, .34, 7.2, mat('#585349'), .2, .17, 0, g);
  box(5.5, 3.5, 6.7, wall, .35, 2.1, 0, g);
  box(5.7, .3, 7.0, wood, .2, 3.9, 0, g);
  // 檐下暗带（廉价 AO），让木构有体积而不是纸片
  box(6.2, .22, 7.15, mat(shade(p.wood, -62)), .2, 3.73, 0, g);
  box(5.5, 1.7, 6.7, mat(shade(p.wall, -18)), .35, 4.8, 0, g);
  box(6.0, .26, 7.1, wood, .2, 5.65, 0, g);

  [-1, 1].forEach(s => {
    const roof = box(3.6, .18, 7.3, tile, .2 + s * 1.55, 6.05, 0, g);
    roof.rotation.z = s * -.34;
    box(.18, .5, 7.3, mat('#6a7570'), .2 + s * 3.1, 5.72, 0, g);
  });
  box(.5, .22, 7.4, tile, .2, 6.35, 0, g);

  [-3.15, -1.6, 1.6, 3.15].forEach(z => box(.22, 3.7, .22, wood, -2.5, 2.05, z, g));
  box(.3, .24, 6.9, wood, -2.5, 3.62, 0, g);
  box(.3, .18, 6.9, accent, -2.5, 5.5, 0, g);

  // 门洞
  box(.12, 2.55, 2.1, deep, -2.56, 1.42, 0, g);
  box(.16, 2.7, .16, wood, -2.62, 1.45, -1.1, g);
  box(.16, 2.7, .16, wood, -2.62, 1.45, 1.1, g);
  box(.16, .18, 2.36, wood, -2.62, 2.78, 0, g);
  box(.1, 2.4, .06, mat('#3b2b20'), -2.66, 1.4, 0, g);

  // 格窗
  [-2.05, 2.05].forEach(z => {
    const win = new T.Mesh(new T.PlaneGeometry(1.7, 1.6), new T.MeshBasicMaterial({ map: texLattice }));
    win.rotation.y = -Math.PI / 2; win.position.set(-2.57, 2.0, z); g.add(win);
  });
  // 二层小窗
  [-1.6, 1.6].forEach(z => {
    const win = new T.Mesh(new T.PlaneGeometry(1.3, .95), new T.MeshBasicMaterial({ map: texLattice }));
    win.rotation.y = -Math.PI / 2; win.position.set(-2.57, 4.85, z); g.add(win);
  });

  // 匾额 + 竖幌
  const plaque = new T.Mesh(new T.PlaneGeometry(2.5, .78), new T.MeshBasicMaterial({ map: makePlaque(cfg.name) }));
  plaque.rotation.y = -Math.PI / 2; plaque.position.set(-2.68, 3.2, 0); g.add(plaque);
  const banner = new T.Mesh(new T.PlaneGeometry(.78, 2.15), new T.MeshBasicMaterial({ map: makeBanner(cfg.sign || cfg.name.slice(0, 2), p.accent), side: T.DoubleSide }));
  banner.rotation.y = -Math.PI / 2; banner.position.set(-2.74, 2.35, 2.65); g.add(banner);

  addLantern(g, -2.95, 3.0, -2.6);
  addLantern(g, -2.95, 3.0, 2.6);

  // 门前台阶 + 根部接触阴影
  box(1.5, .16, 3.2, mat('#5c584e'), -3.35, .08, 0, g);
  const shadow = groundShadow(scene, side * 6.55, cfg.z, 2.4, 8.0, .4);
  if (cfg.prop) addProps(g, cfg.prop);

  if (interactive) {
    const doorX = cfg.doorX !== undefined ? cfg.doorX : side * 5.75;
    const doorZ = cfg.doorZ !== undefined ? cfg.doorZ : cfg.z;
    const faceRotY = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    const spot = addDoorGroundPlaque(cfg, doorX, doorZ, faceRotY);
    g.userData.hitSpot = spot;
    // 门洞区域也可直接点击进店
    const doorHit = box(1.5, 2.8, 3.0,
      new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), -3.4, 1.4, 0, g);
    doorHit.userData.shopId = cfg.id;
    hitMeshes.push(doorHit);
  }
  cfg.group = g;   // 真模型就位后由 placeShopGLB 隐藏程序化墙体
  enlargeShop(g, cfg);
  enlargeShop(shadow, cfg);
  return g;
}

/* 第一期：用真模型替换程序化铺面（cfg.glb 为 true 时）。 */
const glbLoads = [], buildingLoads = [], walkerLoads = [];
let streamDetails = false;
let streetReady;
const glbState = { shop: false, well: false };
const exteriorShopBounds = [];
function isExteriorShopBlocked(x, z) {
  return exteriorShopBounds.some(b => x > b.minX - .24 && x < b.maxX + .24 && z > b.minZ - .24 && z < b.maxZ + .24);
}
/* 离线交付：大资源内联为 base64，由 _offline_patch.js 统一转 Blob URL。 */
function assetURL(key, fallback) {
  return (window.__OFFLINE_URL__ && window.__OFFLINE_URL__(key)) || fallback;
}
// Shared singleton DRACOLoader + camera-first priority streaming queue for instant startup.
const modelQueue = [];
let activeModelLoads = 0, completedModelLoads = 0, totalModelLoads = 0;
let _pumpScheduled = false, _sharedDraco = null;
function getSharedDracoLoader() {
  if (!_sharedDraco) {
    _sharedDraco = new T.DRACOLoader();
    _sharedDraco.setDecoderPath('vendor/three-loaders/libs/draco/');
    _sharedDraco.setWorkerLimit(4);
    _sharedDraco.preload();
  }
  return _sharedDraco;
}
const MODEL_PRIORITY = {
  redcourt_chibi: 0, north_gate: 0, ming_street_lantern: 0, ming_hanging_lantern: 0,
  int_well: 0, jiusi: 1, mihang: 1, jinghua_teahouse: 1, shufang: 1,
  ruifuxiang_new: 2, jishitang: 2, shenji_tiangongfang: 2, songyan: 2,
  ranfang: 3, fuliang_ciyazhai: 3, taixi_gewuzhai: 1, fuji: 3,
  guangyuan: 4, ruibao: 4, south_gate: 0,
  shangyuan_lantern_tower: 5, '灯笼铺': 5, '绣织铺': 5, '百货铺': 5, '茶饮铺': 5,
  // 高面数路人延后加载：先让街景和店铺就位，避免开场卡顿
  bamboo_robe_chibi: 6, peony_fan_walker: 6, changan_chibi: 6, apricot_chibi: 6, zhuyue_chibi: 6,
  red_robe_walker: 6, blue_robe_walker: 6, lavender_hanfu_walker: 6, qingzhi_chibi: 7, brown_hair_youth: 7
};
function resolveModelKey(url, keyHint) {
  return keyHint || (url.indexOf('shop_phase1') >= 0 ? 'shop_phase1'
    : url.indexOf('int_well') >= 0 ? 'int_well'
    : url.indexOf('ruifuxiang_shop') >= 0 ? 'ruifuxiang_shop'
    : url.indexOf('瑞福祥锦缎庄') >= 0 ? 'ruifuxiang_new'
    : url.indexOf('Fuliang_Ciyazhai') >= 0 ? 'fuliang_ciyazhai'
    : url.indexOf('Shenji_Tiangongfang') >= 0 ? 'shenji_tiangongfang'
    : url.indexOf('Jinghua_Teahouse') >= 0 ? 'jinghua_teahouse'
    : url.indexOf('Taixi_Gewuzhai') >= 0 ? 'taixi_gewuzhai'
    : url.indexOf('Shangyuan_Lantern_Tower') >= 0 ? 'shangyuan_lantern_tower'
    : url.indexOf('North_Gate') >= 0 ? 'north_gate'
    : url.indexOf('South_Gate') >= 0 ? 'south_gate'
    : url.indexOf('Ming_Street_Lantern') >= 0 ? 'ming_street_lantern'
    : url.indexOf('Ming_Hanging_Lantern') >= 0 ? 'ming_hanging_lantern'
    : url.indexOf('RedCourt_Chibi') >= 0 ? 'redcourt_chibi'
    : url.indexOf('Changan_Chibi') >= 0 ? 'changan_chibi' : null);
}
function modelProgress() {
  if (window.__GAME_BOOT__) window.__GAME_BOOT__.progress(completedModelLoads, totalModelLoads, activeModelLoads);
  $('startupStatus').style.display = 'none';
}
function schedulePumpModels() {
  if (_pumpScheduled) return;
  _pumpScheduled = true;
  Promise.resolve().then(() => {
    _pumpScheduled = false;
    modelQueue.sort((a, b) => a.prio - b.prio);
    pumpModels();
  });
}
function pumpModels() {
  const maxConc = streamDetails ? 1 : 4;
  if (streamDetails && modelQueue.length) {
    // 快走或自动寻路时，优先拿到玩家身边店铺的原模型和碰撞。
    const near = allShops().filter(s => (s.glbKey || s.key) && Math.abs(s.z - player.position.z) < 36);
    const keys = new Set(near.map(s => s.glbKey || s.key));
    const priority = job => keys.has(job.key) ? 0 : job.prio;
    modelQueue.sort((a, b) => priority(a) - priority(b));
  }
  while (activeModelLoads < maxConc && modelQueue.length) {
    if (!streamDetails && modelQueue[0].prio > 0) break;
    const job = modelQueue.shift(); activeModelLoads++; modelProgress();
    const load = () => loadGLBNow(job.url, job.key);
    load().catch(load).then(job.resolve, job.reject).finally(() => {
      activeModelLoads--; completedModelLoads++; modelProgress();
      setTimeout(pumpModels, streamDetails ? 120 : 0);
    });
  }
}
function loadGLB(url, keyHint) {
  totalModelLoads++;
  const key = resolveModelKey(url, keyHint);
  const prio = (key && MODEL_PRIORITY[key] !== undefined) ? MODEL_PRIORITY[key] : 3;
  const result = new Promise((resolve, reject) => modelQueue.push({ url, key, prio, resolve, reject }));
  modelProgress();
  schedulePumpModels();
  return result;
}
async function loadGLBNow(url, keyHint) {
  const key = resolveModelKey(url, keyHint);
  const bytes = await window.loadModelBytes(key);
  const loader = new T.GLTFLoader();
  loader.setDRACOLoader(getSharedDracoLoader());
  const gltf = await new Promise((resolve, reject) => loader.parse(bytes, 'assets/models/', resolve, reject));
  if (key === 'peony_fan_walker') gltf.scene.userData.walkClip = gltf.animations.find(clip => clip.name === 'Walk');
  return gltf.scene;
}
// Blender 程序化节点导出 GLB 时若未烘焙贴图会落回默认纯白，这里按材质名恢复准确国风底色
const GLB_MAT_COLORS = {
  Stone_Platform: 0x8a8478,
  Stone_Column_Base: 0x9b9487,
  Wood_Red_Column: 0x7c231e,
  Gold_Aged_Carved: 0xc99c4a,
  Wood_Dark_Timber: 0x3b261a,
  Wood_Warm_Lattice: 0x6c4328,
  Wall_Grey_Brick: 0x6b6a66,
  Wall_Lime_Plaster: 0xd9cfbc,
  Roof_Grey_Tile: 0x464c50,
  Roof_Ridge_Stone: 0x5c6063,
  Window_Warm_Paper: 0xead8b0,
  Plaque_Lacquer_BG: 0x1e1311,
  Gold_Plaque_Text: 0xe8bc5c,
  Tassel_Crimson: 0x9e2429,
  Wood_Rustic_Stall: 0x6e4e34,
  Canopy_Canvas: 0xd6c6a6,
  Basket_Wicker: 0x9c7848,
  Ceramic_Dark_Jar: 0x312622,
  Wood_Barrel: 0x6e4d30,
  Iron_Hoop: 0x3b3e42
};
// 1:1 复刻「京华茶楼」等五家主线商铺的多层次明代配色，统一其余 9 家沿街非主线商铺（五家核心商铺与上元广场 4 间铺子均保持 100% 原色不动）
// 实测京华茶楼真实色阶：深枣栗木立柱 #58301e / 暖核桃木窗棂 #7a482c / 老榆木家具 #7c5234 / 做旧暖灰粉墙 #cab89f / 沉稳青砖 #6b6a66 / 暖青石地 #8e8678 / 墨漆描金牌匾
const _retoneTexCache = new Map();
function retoneTextureForMing(tex, role) {
  if (!tex || !tex.image) return tex;
  const img = tex.image;
  const iw = img.width || img.naturalWidth || 0, ih = img.height || img.naturalHeight || 0;
  if (!iw || !ih) return tex;
  const cacheKey = tex.uuid + ':' + role;
  if (_retoneTexCache.has(cacheKey)) return _retoneTexCache.get(cacheKey);
  const w = Math.min(iw, 512), h = Math.min(ih, 512);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  let im;
  try { im = ctx.getImageData(0, 0, w, h); } catch (e) { return tex; }
  const d = im.data;
  // 先统计贴图实际亮度分布（做自适应对比度拉伸，绝不洗平纹理细节）
  let minL = 1, maxL = 0, sumL = 0, cnt = 0;
  for (let i = 0; i < d.length; i += 16) {
    const l = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    if (l < minL) minL = l;
    if (l > maxL) maxL = l;
    sumL += l; cnt++;
  }
  const meanL = cnt ? sumL / cnt : 0.5;
  const spanL = Math.max(0.12, maxL - minL);

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // 保留贴图自身的明暗起伏（-0.5 .. +0.5）
    const rel = clamp((lum - meanL) / spanL, -0.55, 0.55);
    let nr = r, ng = g, nb = b;

    if (role === 'roof') {
      // 保留清爽耐看的明代青灰蓝瓦，增强瓦槽明暗立体感
      const base = clamp(0.46 + rel * 0.42, 0.20, 0.72);
      nr = base * 0.88; ng = base * 0.96; nb = base * 1.07;
    } else if (role === 'wood_dark') {
      // Tier 1：1:1 对齐京华茶楼深枣红栗木立柱与主梁（RGB ~ 92, 52, 32，醇厚偏红棕，绝不发土黄）
      const k = clamp(1.0 + rel * 0.85, 0.48, 1.42);
      nr = (96 / 255) * k; ng = (54 / 255) * k; nb = (34 / 255) * k;
    } else if (role === 'wood_warm') {
      // Tier 2：1:1 对齐京华茶楼暖核桃木窗棂/门扇/挑檐（RGB ~ 130, 78, 46，与深木立柱形成清晰双色层次）
      const k = clamp(1.0 + rel * 0.82, 0.52, 1.38);
      nr = (132 / 255) * k; ng = (79 / 255) * k; nb = (47 / 255) * k;
    } else if (role === 'wood_furn') {
      // Tier 3：1:1 对齐京华茶楼老榆木柜台与家具（RGB ~ 122, 82, 54）
      const k = clamp(1.0 + rel * 0.78, 0.52, 1.36);
      nr = (122 / 255) * k; ng = (82 / 255) * k; nb = (54 / 255) * k;
    } else if (role === 'wall') {
      // 1:1 对齐京华茶楼做旧暖米灰粉墙（RGB ~ 200, 184, 159，保留斑驳旧灰肌理，绝不刺眼惨白）
      const k = clamp(1.0 + rel * 0.34, 0.74, 1.14);
      nr = (200 / 255) * k; ng = (184 / 255) * k; nb = (159 / 255) * k;
    } else if (role === 'brick') {
      // 1:1 对齐京华茶楼沉稳青灰砖墙裙（RGB ~ 108, 106, 101，保留砖块深浅错落与灰缝，绝不发白发青）
      const k = clamp(1.0 + rel * 0.72, 0.56, 1.34);
      nr = (109 / 255) * k; ng = (107 / 255) * k; nb = (102 / 255) * k;
    } else if (role === 'stone') {
      // 1:1 对齐京华茶楼与主街地面的温润老青石板（RGB ~ 142, 134, 118，告别冰冷医院灰瓷砖）
      const k = clamp(1.0 + rel * 0.56, 0.64, 1.28);
      nr = (142 / 255) * k; ng = (134 / 255) * k; nb = (118 / 255) * k;
    } else if (role === 'plaque_gold') {
      // 匾额描金字提亮复新为明代赤金古铜色，彻底告别褪色暗字
      const k = clamp(1.0 + rel * 0.45, 0.72, 1.22);
      nr = (232 / 255) * k; ng = (184 / 255) * k; nb = (86 / 255) * k;
    } else if (role === 'gate_plaque') {
      // 北门/南门牌匾贴图：压深墨漆底板、提亮金字与金边，彻底去除发灰旧感
      if (lum > 0.36) {
        // 金字与金框
        nr = clamp(0.86 + (r - 0.36) * 0.35, 0, 1);
        ng = clamp(0.68 + (g - 0.36) * 0.35, 0, 1);
        nb = clamp(0.28 + (b - 0.36) * 0.25, 0, 1);
      } else {
        // 深沉墨漆底
        nr = r * 0.34; ng = g * 0.30; nb = b * 0.26;
      }
    }
    d[i] = Math.round(clamp(nr, 0, 1) * 255);
    d[i + 1] = Math.round(clamp(ng, 0, 1) * 255);
    d[i + 2] = Math.round(clamp(nb, 0, 1) * 255);
  }
  ctx.putImageData(im, 0, 0);
  const nt = new T.CanvasTexture(cv);
  nt.wrapS = tex.wrapS; nt.wrapT = tex.wrapT;
  nt.repeat.copy(tex.repeat); nt.offset.copy(tex.offset);
  nt.flipY = tex.flipY;
  nt.encoding = tex.encoding;
  nt.needsUpdate = true;
  _retoneTexCache.set(cacheKey, nt);
  return nt;
}

// 共享的明代墨漆牌匾底板材质与古金包边材质（与京华茶楼/瑞福祥牌匾一致）
let _mingPlaqueBgMat = null, _mingPlaqueGoldMat = null;
function getMingPlaqueMats() {
  if (!_mingPlaqueBgMat) {
    _mingPlaqueBgMat = new T.MeshStandardMaterial({ color: 0x1c1410, roughness: 0.42, metalness: 0.08 });
    _mingPlaqueBgMat.name = 'Plaque_Lacquer_BG';
  }
  if (!_mingPlaqueGoldMat) {
    _mingPlaqueGoldMat = new T.MeshStandardMaterial({ color: 0xd9a848, roughness: 0.34, metalness: 0.58 });
    _mingPlaqueGoldMat.name = 'Gold_Plaque_Text';
  }
  return { bg: _mingPlaqueBgMat, gold: _mingPlaqueGoldMat };
}

function classifyNonCoreMat(mName) {
  if (!mName) return null;
  // 牌匾金字单独提亮复新；其余招幌、灯笼、窗纸与店内陈列商品保持鲜活原色
  if (/招牌褪色赭金|招牌_旧金|招牌_金箔字/i.test(mName)) return 'plaque_gold';
  if (/招牌_黑漆/i.test(mName)) return 'plaque_bg';
  if (/灯|窗纸|招幌|亚麻封布|墨迹|白米|黍粟|书页|书衣|棉布|糕点|金饰|银锭|丝绒|封签|陶釉|青花|黄铜|麻绳|干根茎|灰白釉|竹篾/i.test(mName)) return null;
  if (/瓦/i.test(mName)) return 'roof';
  if (/深褐榆木|旧榆木_深棕/i.test(mName)) return 'wood_dark';
  if (/磨损暖木|旧榆木_暖棕/i.test(mName)) return 'wood_warm';
  if (/抽屉_老木|露底木纤维|木/i.test(mName)) return 'wood_furn';
  if (/石灰墙|旧灰泥|石灰剥落/i.test(mName)) return 'wall';
  if (/青砖|灰砖|灰缝/i.test(mName)) return 'brick';
  if (/青石/i.test(mName)) return 'stone';
  return null;
}

function harmonizeNonCoreShopTone(model) {
  const plaqueMats = getMingPlaqueMats();
  const seen = new Set();
  model.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const nm = o.name || '';
    // ① 独立处理书坊/酒肆/米行/染坊的牌匾底板与金边（避免共用木材质导致牌匾发浅、金字看不清）
    if (/匾额_深褐榆木|匾额_旧榆木/.test(nm)) {
      o.material = plaqueMats.bg;
      return;
    }
    if (/匾额包边|匾额木钉/.test(nm)) {
      o.material = plaqueMats.gold;
      return;
    }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => {
      if (!m || seen.has(m)) return;
      seen.add(m);
      const role = classifyNonCoreMat(m.name || '');
      if (!role) return;
      if (role === 'plaque_bg') {
        if (m.color) m.color.setHex(0x1b1410);
        if (m.roughness !== undefined) m.roughness = 0.44;
        m.needsUpdate = true;
        return;
      }
      if (role === 'plaque_gold') {
        if (m.map) m.map = retoneTextureForMing(m.map, 'plaque_gold');
        if (m.color) m.color.setHex(0xf2c55c);
        if (m.metalness !== undefined) m.metalness = 0.52;
        if (m.roughness !== undefined) m.roughness = 0.34;
        m.needsUpdate = true;
        return;
      }
      if (m.map) {
        m.map = retoneTextureForMing(m.map, role);
        if (m.color) m.color.setHex(0xffffff);
      } else if (m.color) {
        if (role === 'roof') m.color.setHex(0x6b7885);
        else if (role === 'wood_dark') m.color.setHex(0x5e3420);
        else if (role === 'wood_warm') m.color.setHex(0x824d2e);
        else if (role === 'wood_furn') m.color.setHex(0x7a5135);
        else if (role === 'wall') m.color.setHex(0xc8b8a0);
        else if (role === 'brick') m.color.setHex(0x6c6b66);
        else if (role === 'stone') m.color.setHex(0x8e8678);
      }
      if (m.roughness !== undefined) {
        if (role === 'wood_dark') m.roughness = 0.72;
        else if (role === 'wood_warm') m.roughness = 0.68;
        else if (role === 'wood_furn') m.roughness = 0.75;
        else if (role === 'wall') m.roughness = 0.92;
        else if (role === 'brick' || role === 'stone') m.roughness = 0.89;
      }
      m.needsUpdate = true;
    });
  });

  // ② 修复松烟墨庄/济世堂/福记糕坊/瑞宝银楼/广源钱庄的檐下悬空缝（门楣 y=4.05 到屋顶椽子 y=4.34）与 4 盏灯笼悬空铜钩（y=3.92 未接上屋檐）
  let hasLintels = false, hasEaveRoof = false;
  let darkWoodMat = null;
  model.traverse(o => {
    if (!o.isMesh) return;
    const nm = o.name || '';
    if (nm.indexOf('04_门楣封板') >= 0) hasLintels = true;
    if (nm.indexOf('05_屋面底板') >= 0) hasEaveRoof = true;
    if (!darkWoodMat && nm.indexOf('03_木构_旧榆木_深棕') >= 0) darkWoodMat = o.material;
    // 将悬空在半空 y=3.65..3.92 的灯笼挂钩向上顺延接实到屋檐椽子 y=4.36
    if (nm.indexOf('07_灯钩_黄铜') >= 0) {
      o.scale.y *= 2.55;
      o.position.y -= 3.65 * 1.55; // 保持底端 y=3.65 紧接吊链不动，顶端延展至 y=4.34 实插椽子
    }
  });
  if (hasLintels && hasEaveRoof) {
    const friezeMat = darkWoodMat || new T.MeshStandardMaterial({ color: 0x5c3320, roughness: 0.74, metalness: 0.0 });
    // 前檐与后檐补实暗栗木承檐枋（填实 y=4.02..4.42，彻底消除门楣与屋顶间透光悬空缝）
    [2.46, -2.54].forEach(fz => {
      const frieze = new T.Mesh(new T.BoxGeometry(9.26, 0.40, 0.24), friezeMat);
      frieze.position.set(0, 4.22, fz);
      frieze.castShadow = true; frieze.receiveShadow = true;
      model.add(frieze);
    });
  }
}
// 精确六平面多边形切分器：在建筑模型局部空间内精准切出矩形门洞（即使整面墙只有2个大三角形，也只裁掉门洞矩形区域，绝不破坏周围墙面与UV）
function carveBoxAperture(model, x0, x1, y0, y1, z0, z1, nameRe) {
  model.updateMatrixWorld(true);
  const holeBox = new T.Box3(new T.Vector3(x0, y0, z0), new T.Vector3(x1, y1, z1));
  const planes = [['x', x0], ['x', x1], ['y', y0], ['y', y1], ['z', z0], ['z', z1]];
  const lerpV = (a, b, t) => ({
    x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
    nx: a.nx + (b.nx - a.nx) * t, ny: a.ny + (b.ny - a.ny) * t, nz: a.nz + (b.nz - a.nz) * t,
    u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t
  });
  const clipHalf = (poly, axis, val, keepPos) => {
    const out = [];
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const cur = poly[i], nxt = poly[(i + 1) % n];
      const dc = (cur[axis] - val) * (keepPos ? 1 : -1);
      const dn = (nxt[axis] - val) * (keepPos ? 1 : -1);
      const inC = dc >= -1e-5, inN = dn >= -1e-5;
      if (inC && inN) out.push(nxt);
      else if (inC && !inN) out.push(lerpV(cur, nxt, dc / (dc - dn)));
      else if (!inC && inN) { out.push(lerpV(cur, nxt, dc / (dc - dn))); out.push(nxt); }
    }
    return out;
  };
  const splitByPlane = (tris, axis, val) => {
    const res = [];
    for (let i = 0; i < tris.length; i++) {
      const tr = tris[i];
      const d0 = tr[0][axis] - val, d1 = tr[1][axis] - val, d2 = tr[2][axis] - val;
      if ((d0 <= 1e-5 && d1 <= 1e-5 && d2 <= 1e-5) || (d0 >= -1e-5 && d1 >= -1e-5 && d2 >= -1e-5)) {
        res.push(tr); continue;
      }
      const negP = clipHalf(tr, axis, val, false);
      for (let k = 1; k + 1 < negP.length; k++) res.push([negP[0], negP[k], negP[k + 1]]);
      const posP = clipHalf(tr, axis, val, true);
      for (let k = 1; k + 1 < posP.length; k++) res.push([posP[0], posP[k], posP[k + 1]]);
    }
    return res;
  };

  const _v = new T.Vector3();
  model.traverse(o => {
    if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes.position) return;
    if (Array.isArray(o.material)) return;
    let p = o.parent, fullName = [o.name, o.userData && o.userData.name].filter(Boolean).join(' ');
    while (p && p !== model) {
      if (p.name) fullName += ' ' + p.name;
      if (p.userData && p.userData.name) fullName += ' ' + p.userData.name;
      p = p.parent;
    }
    if (nameRe) {
      if (typeof nameRe === 'function') { if (!nameRe(o, fullName)) return; }
      else if (!nameRe.test(fullName)) return;
    }
    const ob = new T.Box3().setFromObject(o);
    if (!ob.intersectsBox(holeBox)) return;

    const geom = o.geometry;
    const pos = geom.attributes.position;
    const norm = geom.attributes.normal;
    const uv = geom.attributes.uv;
    const idx = geom.index;
    const count = idx ? idx.count : pos.count;
    const mw = o.matrixWorld;
    const readV = vi => {
      _v.fromBufferAttribute(pos, vi).applyMatrix4(mw);
      return {
        x: _v.x, y: _v.y, z: _v.z,
        nx: norm ? norm.getX(vi) : 0, ny: norm ? norm.getY(vi) : 1, nz: norm ? norm.getZ(vi) : 0,
        u: uv ? uv.getX(vi) : 0, v: uv ? uv.getY(vi) : 0
      };
    };
    let changed = false;
    const outTris = [];
    for (let i = 0; i < count; i += 3) {
      const a = readV(idx ? idx.getX(i) : i);
      const b = readV(idx ? idx.getX(i + 1) : i + 1);
      const c = readV(idx ? idx.getX(i + 2) : i + 2);
      const minX = Math.min(a.x, b.x, c.x), maxX = Math.max(a.x, b.x, c.x);
      const minY = Math.min(a.y, b.y, c.y), maxY = Math.max(a.y, b.y, c.y);
      const minZ = Math.min(a.z, b.z, c.z), maxZ = Math.max(a.z, b.z, c.z);
      if (maxX <= x0 || minX >= x1 || maxY <= y0 || minY >= y1 || maxZ <= z0 || minZ >= z1) {
        outTris.push([a, b, c]); continue;
      }
      changed = true;
      let subs = [[a, b, c]];
      for (let pi = 0; pi < planes.length; pi++) subs = splitByPlane(subs, planes[pi][0], planes[pi][1]);
      for (let si = 0; si < subs.length; si++) {
        const st = subs[si];
        const cx = (st[0].x + st[1].x + st[2].x) / 3;
        const cy = (st[0].y + st[1].y + st[2].y) / 3;
        const cz = (st[0].z + st[1].z + st[2].z) / 3;
        if (cx > x0 + 1e-4 && cx < x1 - 1e-4 && cy > y0 + 1e-4 && cy < y1 - 1e-4 && cz > z0 + 1e-4 && cz < z1 - 1e-4) continue;
        outTris.push(st);
      }
    }
    if (!changed) return;
    if (!outTris.length) { o.visible = false; return; }
    const mInv = mw.clone().invert();
    const nVerts = outTris.length * 3;
    const pArr = new Float32Array(nVerts * 3);
    const nArr = norm ? new Float32Array(nVerts * 3) : null;
    const uvArr = uv ? new Float32Array(nVerts * 2) : null;
    let w = 0;
    for (let i = 0; i < outTris.length; i++) {
      const tr = outTris[i];
      for (let k = 0; k < 3; k++, w++) {
        const vt = tr[k];
        _v.set(vt.x, vt.y, vt.z).applyMatrix4(mInv);
        pArr[w * 3] = _v.x; pArr[w * 3 + 1] = _v.y; pArr[w * 3 + 2] = _v.z;
        if (nArr) { nArr[w * 3] = vt.nx; nArr[w * 3 + 1] = vt.ny; nArr[w * 3 + 2] = vt.nz; }
        if (uvArr) { uvArr[w * 2] = vt.u; uvArr[w * 2 + 1] = vt.v; }
      }
    }
    const ng = new T.BufferGeometry();
    ng.setAttribute('position', new T.BufferAttribute(pArr, 3));
    if (nArr) ng.setAttribute('normal', new T.BufferAttribute(nArr, 3));
    else ng.computeVertexNormals();
    if (uvArr) ng.setAttribute('uv', new T.BufferAttribute(uvArr, 2));
    ng.computeBoundingBox();
    ng.computeBoundingSphere();
    o.geometry = ng;
  });
}

function splitGeomByAxis(geom, axis, cutVal, keepGreater) {
  const pos = geom.attributes.position;
  if (!pos) return null;
  const idx = geom.index;
  const outIdx = [];
  const count = idx ? idx.count : pos.count;
  const getter = axis === 'x' ? 'getX' : (axis === 'y' ? 'getY' : 'getZ');
  for (let i = 0; i < count; i += 3) {
    const a = idx ? idx.getX(i) : i;
    const b = idx ? idx.getX(i + 1) : i + 1;
    const c = idx ? idx.getX(i + 2) : i + 2;
    const cv = (pos[getter](a) + pos[getter](b) + pos[getter](c)) / 3;
    if (keepGreater ? (cv > cutVal) : (cv <= cutVal)) outIdx.push(a, b, c);
  }
  if (!outIdx.length) return null;
  const g2 = geom.clone();
  g2.setIndex(outIdx);
  g2.computeBoundingBox();
  g2.computeBoundingSphere();
  return g2;
}

// 开启紧闭大门并为每座店铺配置「正门入 + 后门/侧门出」真实双通道门户（此时 model 处于局部单位坐标系）
function openBuildingDoors(model, id) {
  model.updateMatrixWorld(true);
  // 优先直接复用当前建筑自身的真实深木构、门扇木纹与老青石材质，确保门框、门扇与台阶纹理色泽 100% 原生融为一体
  let realFrameMat = null, realPanelMat = null, realStoneMat = null;
  model.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const nm = o.name || '';
    if (!realFrameMat && /正门边梃|03_木构_旧榆木_深棕|主立柱|全部立面|承檐木柱/.test(nm)) realFrameMat = o.material;
    if (!realPanelMat && /竖向榆木门板|04_敞开木门|后门框|门窗/.test(nm) && nm.indexOf('窗纸') < 0) realPanelMat = o.material;
    if (!realStoneMat && /柱础|石阶|台阶|墙脚/.test(nm)) realStoneMat = o.material;
  });
  const doorWoodMat = realFrameMat || new T.MeshStandardMaterial({ color: 0x3b2114, roughness: 0.78, metalness: 0.0, envMapIntensity: 0.22 });
  const doorPanelMat = realPanelMat || doorWoodMat;
  const stepStoneMat = realStoneMat || new T.MeshStandardMaterial({ color: 0x625d55, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.20 });
  const addStep = (w, h, d, x, y, z) => {
    const st = new T.Mesh(new T.BoxGeometry(w, h, d), stepStoneMat);
    st.name = '门前台阶踏步';
    st.position.set(x, y, z);
    st.castShadow = true; st.receiveShadow = true;
    model.add(st);
  };
  const swingNodesAround = (nodes, hx, hy, hz, angleY) => {
    if (!nodes.length) return;
    const piv = new T.Group();
    piv.name = '开启门扇轴';
    piv.position.set(hx, hy, hz);
    piv.rotation.y = angleY;
    const shift = new T.Group();
    shift.position.set(-hx, -hy, -hz);
    piv.add(shift);
    model.add(piv);
    nodes.forEach(n => shift.add(n));
  };

  if (id === 'arms') {
    // 1) 神机天工坊：推开紧闭的「正门左扇 · 旋转门轴」与「正门右扇 · 旋转门轴」，形成宏阔正门入口
    let annexDoor = null;
    model.traverse(o => {
      if (!o.name) return;
      if (o.name.indexOf('正门左扇') >= 0) o.rotation.y = Math.PI * 0.48;
      else if (o.name.indexOf('正门右扇') >= 0) o.rotation.y = -Math.PI * 0.48;
      else if (o.isMesh && o.name === '附房后门') annexDoor = o;
      // 移开紧贴新开后堂门洞正后方（X∈[-1.3,1.3], Z∈[-7.5,-5.5]）的一条长木凳，保证穿堂走入后院完全顺畅无阻
      else if (o.isMesh && /凳|条案|木箱/.test(o.name)) {
        const b = new T.Box3().setFromObject(o);
        if (b.max.x > -1.1 && b.min.x < 1.1 && b.max.z > -7.5 && b.min.z < -5.2) o.position.x -= 2.4;
      }
    });
    if (annexDoor) swingNodesAround([annexDoor], 6.52, 0.19, 0.44, -Math.PI * 0.46);
    // 2) 打通主堂后墙中央（两根承檐木柱 X=±1.19 之间），加高加宽门洞（净高约 4.56m），确保主角从容穿堂走入后院
    carveBoxAperture(model, -1.01, 1.01, 0.16, 3.50, -6.28, -5.42, /后立面墙|后墙下层木格窗/);
    [-1.02, 1.02].forEach(jx => {
      const jamb = new T.Mesh(new T.BoxGeometry(0.14, 3.36, 0.50), doorWoodMat);
      jamb.name = '后堂门框立柱'; jamb.position.set(jx, 1.88, -5.80);
      jamb.castShadow = true; jamb.receiveShadow = true; model.add(jamb);
    });
    const lintel = new T.Mesh(new T.BoxGeometry(2.20, 0.16, 0.52), doorWoodMat);
    lintel.name = '后堂门框横楣'; lintel.position.set(0, 3.52, -5.80); model.add(lintel);
    [-1, 1].forEach(s => {
      const leaf = new T.Mesh(new T.BoxGeometry(0.96, 3.22, 0.08), doorPanelMat);
      leaf.name = '后堂敞开木门';
      leaf.position.set(s * 1.02, 1.85, -6.48);
      leaf.rotation.y = Math.PI / 2 + s * 0.08;
      leaf.castShadow = true; leaf.receiveShadow = true; model.add(leaf);
    });
    addStep(2.20, 0.28, 0.78, 0, 0.14, -6.32);
  } else if (id === 'foreign') {
    // 泰西格物斋：正门敞开；将「背面双开板门」与「双门铜环」沿中缝拆为左右两扇向后廊推开，直通后院石阶与院后门
    const backDoorMeshes = [];
    model.traverse(o => {
      if (o.isMesh && o.name && (o.name.indexOf('背面双开板门') >= 0 || o.name.indexOf('双门铜环') >= 0)) backDoorMeshes.push(o);
    });
    backDoorMeshes.forEach(m => {
      [false, true].forEach(isRight => {
        const sg = splitGeomByAxis(m.geometry, 'x', 0, isRight);
        if (!sg) return;
        const nm = new T.Mesh(sg, m.material);
        nm.name = m.name + (isRight ? '_右扇' : '_左扇');
        nm.position.copy(m.position); nm.rotation.copy(m.rotation); nm.scale.copy(m.scale);
        nm.castShadow = true; nm.receiveShadow = true;
        swingNodesAround([nm], isRight ? 0.79 : -0.79, 0, -2.89, isRight ? Math.PI * 0.47 : -Math.PI * 0.47);
      });
      m.visible = false;
    });
    // 打通后门正前方的书斋背部木护墙（原本正好挡在敞开的后门内侧）
    carveBoxAperture(model, -1.05, 1.05, 0.5, 1.95, -2.45, -2.0, /书斋背部木护墙/);
  } else if (id === 'porcelain') {
    // 浮梁瓷雅斋：打通内院后堂格扇中门，并将后立面板门向侧推开，实现前门入、内院穿堂、后门出
    carveBoxAperture(model, -1.36, 1.36, 0.36, 3.36, -8.75, -8.32, /内院后堂格扇/);
    carveBoxAperture(model, 2.70, 4.27, 0.34, 3.32, -10.45, -9.88, /后立面白墙/);
    const rearDoors = [];
    model.traverse(o => {
      if (o.isMesh && o.name && (o.name === '后立面板门' || o.name === '后门榆木拼板' || o.name === '后门铜环')) rearDoors.push(o);
    });
    swingNodesAround(rearDoors, 2.71, 0, -10.30, -Math.PI * 0.46);
    addStep(1.76, 0.42, 0.85, 3.49, 0.21, -10.68);
  } else if (id === 'tea') {
    // 京华茶楼：对齐四面墙体上层灰泥（Plaster）与下层青砖（Brick）中心面，避免室内立柱上半截被灰泥墙吞没
    model.traverse(o => {
      if (!o.isMesh || !o.material || o.material.name !== 'Plaster') return;
      const pName = o.parent ? (o.parent.userData.name || o.parent.name || '') : '';
      if (pName.indexOf('朝院 · 墙体') >= 0) o.position.z -= 0.16;
      else if (pName.indexOf('临街 · 墙体') >= 0) o.position.z += 0.16;
      else if (pName.indexOf('左侧 · 墙体') >= 0) o.position.x -= 0.16;
      else if (pName.indexOf('右侧 · 墙体') >= 0) o.position.x += 0.16;
    });
    // 开启朝院后墙中央双扇实木后门（X∈[-1.46,1.46]）与西侧实木便门（X∈[-7.42,-6.40]），并微移正后方晒青竹架留出通畅过道
    carveBoxAperture(model, -1.46, 1.46, 0.48, 3.60, -5.48, -4.32, /朝院 · 格窗与门扇|朝院 · 墙体与木构/);
    carveBoxAperture(model, -7.41, -6.41, 0.56, 3.01, -5.48, -4.32, /朝院 · 格窗与门扇|朝院 · 墙体与木构/);
    [-1, 1].forEach(s => {
      const leaf = new T.Mesh(new T.BoxGeometry(1.36, 3.00, 0.09), doorPanelMat);
      leaf.name = '茶楼后门敞开木扇';
      leaf.position.set(s * 1.48, 2.02, -5.24);
      leaf.rotation.y = Math.PI / 2 - s * 0.12;
      leaf.castShadow = true; leaf.receiveShadow = true; model.add(leaf);
    });
    const sideLeaf = new T.Mesh(new T.BoxGeometry(0.94, 2.42, 0.08), doorPanelMat);
    sideLeaf.name = '茶楼后门敞开木扇';
    sideLeaf.position.set(-7.42, 1.79, -5.12);
    sideLeaf.rotation.y = Math.PI / 2 + 0.12;
    sideLeaf.castShadow = true; sideLeaf.receiveShadow = true; model.add(sideLeaf);
    addStep(1.04, 0.14, 0.56, -6.91, 0.35, -5.42);
    // （晒青竹架的位置在家具聚类之后由 relayoutTeaFurn 统一调整，此处不再位移，避免节点与子网格重复位移）
    // 二层雅间：仅打通朝向楼梯厅的前立面墙（保留 3 间单间之间的隔断侧墙，留一面进入、不封死），并分三间清除半空悬空的字画、挂轴木杆与三角挂片（避开 X=±1.60 单间隔断墙）
    carveBoxAperture(model, -4.95, 4.95, 4.25, 6.95, 1.15, 1.45, /二层雅间/);
    carveBoxAperture(model, -3.75, -1.72, 5.30, 6.45, 2.38, 2.58, /二层雅间/);
    carveBoxAperture(model, -1.48,  1.48, 5.30, 6.45, 2.38, 2.58, /二层雅间/);
    carveBoxAperture(model,  1.72,  3.75, 5.30, 6.45, 2.38, 2.58, /二层雅间/);
  } else if (id === 'silk') {
    // 瑞福祥锦缎庄：清除一楼布匹端面脱离悬空的暗色螺旋圈（布卷芯暗），保持一楼地面与柜架整洁
    model.traverse(o => {
      if (!o.isMesh || !o.material || o.material.name !== '布卷芯暗') return;
      const pName = o.parent ? (o.parent.userData.name || o.parent.name || '') : '';
      if (pName.indexOf('选布铺面') >= 0) o.visible = false;
    });
    // 瑞福祥锦缎庄：正门敞开；在一楼后侧既有青石台阶（Z=-7.25）正对处开启双扇后门
    carveBoxAperture(model, -1.46, 1.46, 0.56, 3.72, -6.62, -5.85, /门窗 · 花格与裙板/);
    [-1, 1].forEach(s => {
      const leaf = new T.Mesh(new T.BoxGeometry(1.38, 3.05, 0.09), doorPanelMat);
      leaf.name = '后门开启花格扇';
      leaf.position.set(s * 1.46, 2.12, -6.92);
      leaf.rotation.y = Math.PI / 2 - s * 0.14;
      leaf.castShadow = true; leaf.receiveShadow = true; model.add(leaf);
    });
  } else if (['jiusi', 'mihang', 'shufang', 'ranfang'].indexOf(id) >= 0) {
    // 酒肆/米行/书坊/染坊：正门敞开；推开后院「04_后勤木门/门扇」并裁通后墙背衬
    const backDoors = [];
    const db = new T.Box3();
    model.traverse(o => {
      if (o.isMesh && o.name && /04_后勤木门|04_后勤门扇|04_后门铁环/.test(o.name)) {
        backDoors.push(o);
        db.union(new T.Box3().setFromObject(o));
      }
    });
    if (backDoors.length && !db.isEmpty()) {
      carveBoxAperture(model, db.min.x - 0.03, db.max.x + 0.03, 0.18, db.max.y + 0.04, db.min.z - 0.36, db.max.z + 0.36, /02_后墙/);
      const cz = (db.min.z + db.max.z) * 0.5;
      swingNodesAround(backDoors, db.min.x, 0, cz, -Math.PI * 0.47);
      addStep((db.max.x - db.min.x) + 0.36, 0.30, 0.76, (db.min.x + db.max.x) * 0.5, 0.15, db.min.z - 0.38);
    }
  } else if (['jishitang', 'songyan', 'fuji', 'ruibao', 'guangyuan'].indexOf(id) >= 0) {
    // 济世堂/松烟墨庄/福记糕坊/瑞宝银楼/广源钱庄：正门敞开；在开阔胡同侧（X=+4.62）开启双扇侧木门与青石踏步，实现正门入、侧胡同门出
    model.traverse(o => {
      if (o.isMesh && o.name && o.name.indexOf('04_侧窗1_') === 0) o.visible = false;
    });
    carveBoxAperture(model, 4.25, 4.90, 0.38, 3.22, -0.78, 0.78, /02_墙体|02_砖墙裙/);
    [-0.80, 0.80].forEach(jz => {
      const jamb = new T.Mesh(new T.BoxGeometry(0.24, 2.86, 0.13), doorWoodMat);
      jamb.name = '侧门木框立柱'; jamb.position.set(4.60, 1.82, jz);
      jamb.castShadow = true; jamb.receiveShadow = true; model.add(jamb);
    });
    const lintel = new T.Mesh(new T.BoxGeometry(0.26, 0.15, 1.76), doorWoodMat);
    lintel.name = '侧门木框横楣'; lintel.position.set(4.60, 3.22, 0); model.add(lintel);
    [-1, 1].forEach(s => {
      const leaf = new T.Mesh(new T.BoxGeometry(0.08, 2.72, 0.74), doorPanelMat);
      leaf.name = '侧门敞开木扇';
      leaf.position.set(4.96, 1.80, s * 0.78);
      leaf.rotation.y = Math.PI / 2 - s * 0.15;
      leaf.castShadow = true; leaf.receiveShadow = true; model.add(leaf);
    });
    addStep(0.86, 0.44, 1.84, 5.02, 0.22, 0);
  } else if (id && id.indexOf('plaza_') === 0) {
    // 上元广场四间商铺：打通右侧竹棚走入通道与后方既有「后门框」双扇木门，实现竹棚侧入、后门出
    carveBoxAperture(model, 2.65, 3.15, 0.28, 3.10, -0.82, 0.48, /山墙竖板|山墙横枋|山墙竖枋|侧栏槛/);
    carveBoxAperture(model, -0.62, 0.62, 0.28, 3.10, -1.88, -1.48, /背面拼缝板|后墙竖框|后墙系梁/);
    model.traverse(o => {
      if (o.isMesh && o.name && (o.name === '后门环' || o.name === '后门铜铰')) o.visible = false;
    });
    [-1, 1].forEach(s => {
      const leaf = new T.Mesh(new T.BoxGeometry(0.58, 2.68, 0.07), doorPanelMat);
      leaf.name = '广场铺后门木扇';
      leaf.position.set(s * 0.62, 1.70, -2.04);
      leaf.rotation.y = Math.PI / 2 - s * 0.14;
      leaf.castShadow = true; leaf.receiveShadow = true; model.add(leaf);
    });
  }
}

function offsetSurfaceMaterial(material, offset) {
  const copy = material.clone();
  copy.polygonOffset = true;
  copy.polygonOffsetFactor = offset;
  copy.polygonOffsetUnits = offset;
  return copy;
}

function stabilizeShopWallSurfaces(model) {
  // These surfaces share planes in the exported shop models. Give the trim
  // priority over the plaster without moving the doorway or collision mesh.
  const depthLayers = [
    [/^02_灰泥外墙_/, 2],
    [/^02_墙裙底灰_/, -1],
    [/^03_外墙横枋_/, -1],
    [/^03_外墙木柱_/, -2],
    [/^04_中央敞门-?1_磨损暖木$/, -1]
  ];
  model.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material) return;
    const layer = depthLayers.find(([pattern]) => pattern.test(mesh.userData.name || mesh.name));
    if (!layer) return;
    const offsetMaterial = material => offsetSurfaceMaterial(material, layer[1]);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(offsetMaterial) : offsetMaterial(mesh.material);
  });
}

function stabilizeSilkStairSurfaces(model) {
  model.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material) return;
    // glTF stores these multi-material nodes as groups of primitive meshes.
    const surfaces = mesh.userData.name || mesh.parent?.userData.name || mesh.name;
    const stairs = /^双跑木阶 · 踏面与梁(?:\.001)?$/.test(surfaces);
    const opening = /^地面及楼梯开口\.00[12]$/.test(surfaces);
    if (!stairs && !opening) return;
    const offsetMaterial = material => {
      if (material.name === '深栗木') return offsetSurfaceMaterial(material, 2);
      if ((stairs && /^(上蜡榉木|蜂蜡地板 [1-6])$/.test(material.name)) ||
          (opening && material.name === '棕红细木')) {
        return offsetSurfaceMaterial(material, -2);
      }
      return material;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(offsetMaterial) : offsetMaterial(mesh.material);
  });
}

function placeShopGLB(cfg) {
  const url = typeof cfg.glb === 'string' ? cfg.glb : 'assets/models/shop_phase1.glb';
  return loadGLB(url, cfg.glbKey).then(model => {
    glbState.shop = true;
    glbState[cfg.id] = true;
    model.name = 'shop-' + cfg.id;
    const side = cfg.side === 'L' ? -1 : 1;
    const HIDE_GROUND_KEYS = [
      'Ground_Cobblestone', '整座地台', '街巷铺石',
      '院落与街巷基底', '错缝青石板', '石隙浅积水',
      '夯土与地面', '正门青石前坪'
    ];
    // 浮梁瓷雅斋室内穿模博古架的旧木梯与扶手节点：加载时直接删除
    const REMOVE_PORCELAIN_STAIR = cfg.id === 'porcelain'
      ? ['木梯扶手', '穿廊木梯栏杆', '穿廊木梯踏步', '穿廊木梯踢面']
      : null;
    const toRemove = [];
    model.traverse(o => {
      if (REMOVE_PORCELAIN_STAIR && o.name && REMOVE_PORCELAIN_STAIR.some(k => o.name.indexOf(k) >= 0)) {
        toRemove.push(o); return;
      }
      if (o.name && HIDE_GROUND_KEYS.some(k => o.name.indexOf(k) >= 0)) { o.visible = false; return; }
      if (o.isLight) { toRemove.push(o); return; }
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
          if (m && !m.map && m.name && GLB_MAT_COLORS[m.name] !== undefined && m.color) {
            m.color.setHex(GLB_MAT_COLORS[m.name]);
          }
        });
      }
    });
    toRemove.forEach(l => l.parent && l.parent.remove(l));
    // 非主线商铺统一对齐五家核心商铺色调（五家主线 core 店铺完全不动）
    if (!cfg.core) harmonizeNonCoreShopTone(model);
    // 在局部单位坐标下开启紧闭大门与后/侧出口门扇
    openBuildingDoors(model, cfg.id);
    // 在家具聚类重排之前先提取原始未拆分的桃花树与金秋树原型，避免树干与枝冠分离移位
    const taixiTreeProtos = cfg.id === 'foreign' ? extractTaixiTrees(model) : null;
    fitShopFurnishings(model, cfg);
    if (cfg.id === 'tea') relayoutTeaFurn(model);
    if (cfg.id === 'foreign') relayoutForeignFurn(model);
    if (['mihang', 'jiusi', 'shufang'].includes(cfg.id)) stabilizeShopWallSurfaces(model);
    if (cfg.id === 'silk') stabilizeSilkStairSurfaces(model);
    // 严格 1:1:1 等比例精准放大，杜绝非等比拉伸造成屋架、梁柱错位或器物变形
    if (cfg.glbScale) model.scale.setScalar(cfg.glbScale);
    // 模型本地：面阔沿 X、进深沿 Z、店门朝 +Z。
    model.position.set(side * (cfg.glbFrontOffset || 11.8), 0, cfg.z);
    model.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    if (!cfg.glbKeepOwnPlaque) {
      const plaque = new T.Mesh(new T.PlaneGeometry(1.6, 0.42),
        new T.MeshBasicMaterial({ map: makePlaque(cfg.name) }));
      plaque.position.set(0, 2.3, 3.56); model.add(plaque);
      const banner = new T.Mesh(new T.PlaneGeometry(0.6, 1.7),
        new T.MeshBasicMaterial({ map: makeBanner(cfg.sign || cfg.name.slice(0, 2), cfg.palette.accent), side: T.DoubleSide }));
      banner.position.set(1.9, 1.7, 3.9); model.add(banner);
    }
    enlargeShop(model, cfg, 'shop_model');
    scene.add(model);
    registerStatic(model, cfg.group);
    registerWalkable(model);
    // 全场景所有店铺一律启用三角形级高精度实体墙体/窗格/柜架碰撞：所有墙面均不可穿透，只能从门进、从门出
    registerSolidWalls(model);
    registerCameraOccluders(model);
    // 泰西格物斋加载完成后，使用原始未拆分的桃花树与两棵金秋树原型种到全街两侧及上元灯会广场周边
    if (cfg.id === 'foreign') plantTaixiTreesFromGLB(taixiTreeProtos);
    return model;
  });
}
// 收集 3D 建筑内真实可站立的台阶、台基、石台、院落地面、楼梯与楼层地板，杜绝任何建筑地陷
const FORCE_WALK_KEYS = [
  '楼梯', '踏步', '踏板', '踏面', '木阶', '台阶', '台基', '石台', '平台', '逐块石板', '石板', '门槛',
  '地板', '地面', '地坪', '铺地', '石地', '步道', '踏道', '铺石', '台明', '院落', '地基', '铺砖', '地砖',
  'Stair', 'Step', 'Floor', 'Platform', 'Deck'
];
const NON_WALK_KEYS = [
  '屋面', '瓦', '脊', '椽', '檐', '匾', '牌', '灯', '树', '叶', '窗', '门扇', '敞门', '木扇', '帘', '幌', '旗',
  'Roof', 'Tile', 'Ridge', 'Window', 'Plaque', 'Lantern', 'Canopy', 'Tassel', 'Banner',
  '桌', '椅', '凳', '案', '架', '柜', '缸', '桶', '瓶', '壶', '碗', '钟', '地球仪', '望远镜',
  '画', '卷轴', '茶座', 'Table', 'Chair', 'Desk', 'Shelf', 'Jar', 'Barrel', 'Stall',
  'Beam', '梁', '柱', 'Column', 'Pillar', '栏', '扶手'
];
function registerWalkable(root, blockLedge) {
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    if (o.material && o.material.name && o.material.name.indexOf('暗架') >= 0) return;
    let p = o.parent, fullName = o.name || '';
    while (p && p !== root) {
      if (!p.visible) return;
      if (p.name) fullName += ' ' + p.name;
      p = p.parent;
    }
    const forceWalk = FORCE_WALK_KEYS.some(k => fullName.indexOf(k) >= 0);
    if (!forceWalk && fullName && NON_WALK_KEYS.some(k => fullName.indexOf(k) >= 0)) return;
    const b = new T.Box3().setFromObject(o);
    if ((b.max.x - b.min.x) < 0.35 || (b.max.z - b.min.z) < 0.35 || b.min.y > 48.0) return;
    walkableMeshes.push({ mesh: o, box: b, blockLedge: !!blockLedge });
  });
}
// 9 点脚掌区域采样（中心 + 8 向 0.28m），跨过一切石板缝隙并兼容双面/翻转法线地面，彻底杜绝地陷
const FOOT_PTS = [
  [0, 0], [0.28, 0], [-0.28, 0], [0, 0.28], [0, -0.28],
  [0.20, 0.20], [-0.20, 0.20], [0.20, -0.20], [-0.20, -0.20]
];
function sampleGroundY(x, z, curY) {
  const maxStep = curY > 0.20 ? 1.65 : 2.05;
  const cands = [];
  for (let i = 0; i < walkableMeshes.length; i++) {
    const e = walkableMeshes[i];
    if (x + 0.34 >= e.box.min.x && x - 0.34 <= e.box.max.x &&
        z + 0.34 >= e.box.min.z && z - 0.34 <= e.box.max.z &&
        e.box.min.y <= curY + maxStep && e.box.max.y >= -0.25) {
      cands.push(e.mesh);
    }
  }
  if (!cands.length) return 0;
  let bestY = 0;
  for (let k = 0; k < FOOT_PTS.length; k++) {
    const px = x + FOOT_PTS[k][0], pz = z + FOOT_PTS[k][1];
    groundRay.set(_rayOrig.set(px, curY + maxStep, pz), _downDir);
    groundRay.far = curY + maxStep + 1.5;
    const hits = groundRay.intersectObjects(cands, false);
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      if (h.point.y < 0 || h.point.y > curY + maxStep) continue;
      if (h.face) {
        _normMat.getNormalMatrix(h.object.matrixWorld);
        _hitN.copy(h.face.normal).applyMatrix3(_normMat).normalize();
        if (Math.abs(_hitN.y) < 0.62) continue;
      }
      if (h.point.y > bestY) bestY = h.point.y;
    }
  }
  return bestY;
}
// 上元灯楼高台实体侧墙与护栏边界检测（1.5x 等比放大后圆心 (0, 241.0)，内切八角大柱半径 11.25m）
const BODY_PTS = [[0, 0], [0.52, 0], [-0.52, 0], [0, 0.52], [0, -0.52], [0.37, 0.37], [-0.37, 0.37], [0.37, -0.37], [-0.37, -0.37]];
function isTowerWallBlocked(x, z, curY) {
  const tdx = Math.abs(x), tdz = Math.abs(z - (241.0 + STREET_EXT));
  if (Math.max(tdx, tdz, (tdx + tdz) * 0.70710678) < 11.25) return true;
  const cands = [];
  for (let i = 0; i < walkableMeshes.length; i++) {
    const e = walkableMeshes[i];
    if (!e.blockLedge) continue;
    if (x + 0.58 >= e.box.min.x && x - 0.58 <= e.box.max.x &&
        z + 0.58 >= e.box.min.z && z - 0.58 <= e.box.max.z &&
        e.box.min.y <= curY + 5.1 && e.box.max.y >= -0.25) {
      cands.push(e.mesh);
    }
  }
  if (!cands.length) return false;
  const stepY = sampleGroundY(x, z, curY);
  if (curY > 2.7 && stepY < curY - 1.95) return true;
  if (stepY < 0.22) {
    for (let k = 0; k < BODY_PTS.length; k++) {
      const px = x + BODY_PTS[k][0], pz = z + BODY_PTS[k][1];
      groundRay.set(_rayOrig.set(px, curY + 4.95, pz), _downDir);
      groundRay.far = 5.2;
      const hits = groundRay.intersectObjects(cands, false);
      for (let i = 0; i < hits.length; i++) {
        const h = hits[i];
        if (h.point.y <= curY + 1.68 || h.point.y > curY + 4.8) continue;
        if (h.face) {
          _normMat.getNormalMatrix(h.object.matrixWorld);
          _hitN.copy(h.face.normal).applyMatrix3(_normMat).normalize();
          if (_hitN.y < 0.62) continue;
        }
        return true;
      }
    }
  }
  return false;
}
// 全场景高精度三角形级实体墙体/窗格/立柱/柜架/院墙碰撞系统（全城 20 座建筑与城门均严禁穿墙，只能从敞开的门洞通行）
const SOLID_SKIP_RE = /踏步|踏板|踏面|木阶|台阶|台基|逐块石板|铺地|铺石|地面|地坪|地板|门槛|散水|前坪|院地|走廊面|楼板|暗架|幌|旗|绶|流苏|穗|吊线|挂线|细草|花枝|白花|枝冠|树叶|叶簇|灯罩|纸绢灯|暖纱灯|宫灯|花灯|红灯|字形|题字|匾字|牌匾|门额|石额|抱柱联|铜环|门环|铁环|拉手|阴影|积水|剥落|灰缝|桌旗|案上|茶盏|碗|杯盘|药方纸|摊开账册|手写签/i;
function registerSolidWalls(root) {
  root.updateMatrixWorld(true);
  const rb = new T.Box3().setFromObject(root);
  if (!solidWallBounds) solidWallBounds = rb.clone();
  else solidWallBounds.union(rb);
  root.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    let p = o.parent, fullName = o.name || '';
    while (p && p !== root) {
      if (!p.visible) return;
      if (p.name) fullName += ' ' + p.name;
      p = p.parent;
    }
    if (SOLID_SKIP_RE.test(fullName)) return;
    const b = new T.Box3().setFromObject(o);
    if ((b.max.y - b.min.y) < 0.30 || b.max.y < 0.78) return;
    solidWallMeshes.push({ mesh: o, box: b });
  });
}
// 收集第三人称防穿墙弹簧臂检测网格（外墙、山墙、屋面、挑檐、门楼梁柱等，自动排除细碎桌椅摆件、灯笼与树叶避免镜头抖动）
const CAM_OCC_SKIP_RE = /踏步|踏板|踏面|木阶|台阶|台基|石板|铺地|铺石|地面|地坪|地板|门槛|散水|前坪|院地|暗架|幌|旗|绶|流苏|穗|吊线|挂线|细草|花枝|白花|枝冠|树叶|叶簇|松针|灯|桌|椅|凳|案|瓶|罐|壶|碗|盘|杯|书|册|纸|笔|墨|砚|秤|银|钱|布|绸|缎|茶|桶|缸|筐|篮|车|架|炉|灶|钟|球|镜|字形|题字|匾|联|环|钉|扣|拉手|阴影|积水|剥落|灰缝/i;
function registerCameraOccluders(root) {
  root.updateMatrixWorld(true);
  const rb = new T.Box3().setFromObject(root);
  if (!camOccBounds) camOccBounds = rb.clone();
  else camOccBounds.union(rb);
  root.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    let p = o.parent, fullName = o.name || '';
    while (p && p !== root) {
      if (!p.visible) return;
      if (p.name) fullName += ' ' + p.name;
      p = p.parent;
    }
    if (CAM_OCC_SKIP_RE.test(fullName)) return;
    const b = new T.Box3().setFromObject(o);
    const sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z;
    if (sy < 0.35 || b.max.y < 1.15 || (sx < 0.45 && sz < 0.45)) return;
    cameraOccluderMeshes.push({ mesh: o, box: b });
  });
}
const WALL_PROBE_DIRS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]
];
function isSolidWallBlocked(oldX, oldZ, nx, nz, curY) {
  if (!solidWallBounds || !solidWallMeshes.length) return false;
  if (nx < solidWallBounds.min.x - 1.0 || nx > solidWallBounds.max.x + 1.0 ||
      nz < solidWallBounds.min.z - 1.0 || nz > solidWallBounds.max.z + 1.0) return false;
  const rBody = 0.44 + Math.max(0, playerHeight - ORIGINAL_PLAYER_HEIGHT) * 0.16;
  const yLow = curY + 0.96, yHigh = curY + 1.90;
  const yFurniture = curY + 0.38;
  const minX = Math.min(oldX, nx) - rBody - 0.12, maxX = Math.max(oldX, nx) + rBody + 0.12;
  const minZ = Math.min(oldZ, nz) - rBody - 0.12, maxZ = Math.max(oldZ, nz) + rBody + 0.12;
  const cands = [];
  const furniture = [];
  for (let i = 0; i < solidWallMeshes.length; i++) {
    const e = solidWallMeshes[i];
    if (maxX >= e.box.min.x && minX <= e.box.max.x &&
        maxZ >= e.box.min.z && minZ <= e.box.max.z &&
        e.box.max.y >= yFurniture && e.box.min.y <= yHigh + 0.15) {
      if (e.box.max.y >= yLow - 0.15) cands.push(e.mesh);
      if (e.mesh.userData.lowFurniture && e.box.min.y <= yFurniture) furniture.push(e.mesh);
    }
  }
  if (!cands.length && !furniture.length) return false;
  const dx = nx - oldX, dz = nz - oldZ, moveD = Math.hypot(dx, dz);
  const checkHits = hits => {
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      if (h.face) {
        _normMat.getNormalMatrix(h.object.matrixWorld);
        _hitN.copy(h.face.normal).applyMatrix3(_normMat).normalize();
        if (Math.abs(_hitN.y) > 0.72) continue;
      }
      return true;
    }
    return false;
  };
  if (moveD > 1e-4) {
    _wallDir.set(dx / moveD, 0, dz / moveD);
    wallRay.far = moveD + rBody;
    for (let hi = 0; hi < 2; hi++) {
      wallRay.set(_rayOrig.set(oldX, hi === 0 ? yLow : yHigh, oldZ), _wallDir);
      if (checkHits(wallRay.intersectObjects(cands, false))) return true;
    }
    if (furniture.length) {
      wallRay.set(_rayOrig.set(oldX, yFurniture, oldZ), _wallDir);
      if (checkHits(wallRay.intersectObjects(furniture, false))) return true;
    }
  }
  wallRay.far = rBody;
  for (let k = 0; k < WALL_PROBE_DIRS.length; k++) {
    _wallDir.set(WALL_PROBE_DIRS[k][0], 0, WALL_PROBE_DIRS[k][1]);
    wallRay.set(_rayOrig.set(nx, yLow, nz), _wallDir);
    if (checkHits(wallRay.intersectObjects(cands, false))) return true;
    wallRay.set(_rayOrig.set(nx, yHigh, nz), _wallDir);
    if (checkHits(wallRay.intersectObjects(cands, false))) return true;
    if (furniture.length) {
      wallRay.set(_rayOrig.set(nx, yFurniture, nz), _wallDir);
      if (checkHits(wallRay.intersectObjects(furniture, false))) return true;
    }
  }
  return false;
}
function splitGeomByZ(geom, zCut, keepGreater) {
  return splitGeomByAxis(geom, 'z', zCut, keepGreater);
}
function normalizeTreeGroup(g, targetH) {
  g.updateMatrixWorld(true);
  const b = new T.Box3().setFromObject(g);
  if (!isFinite(b.min.y)) return null;
  const minY = b.min.y;
  const h = Math.max(0.1, b.max.y - b.min.y);
  let sx = 0, sz = 0, cnt = 0;
  const v = new T.Vector3();
  g.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position;
    const idx = o.geometry.index;
    const n = idx ? idx.count : pos.count;
    const step = Math.max(1, Math.floor(n / 6000));
    for (let i = 0; i < n; i += step) {
      const vi = idx ? idx.getX(i) : i;
      v.fromBufferAttribute(pos, vi).applyMatrix4(o.matrixWorld);
      if (v.y <= minY + 0.45) { sx += v.x; sz += v.z; cnt++; }
    }
  });
  const cx = cnt ? sx / cnt : (b.min.x + b.max.x) * .5;
  const cz = cnt ? sz / cnt : (b.min.z + b.max.z) * .5;
  const wrap = new T.Group();
  g.position.set(-cx, -minY, -cz);
  wrap.add(g);
  wrap.scale.setScalar(targetH / h);
  const outer = new T.Group();
  outer.add(wrap);
  return outer;
}
function extractTaixiTrees(model) {
  const peachMeshes = [], goldMeshes = [];
  model.traverse(o => {
    if (!o.isMesh) return;
    let p = o, isPeach = false, isGold = false;
    while (p && p !== model) {
      if (p.name && p.name.indexOf('花木枝冠') >= 0) isPeach = true;
      if (p.name && p.name.indexOf('金秋枝冠') >= 0) isGold = true;
      p = p.parent;
    }
    if (isPeach) peachMeshes.push(o);
    else if (isGold) goldMeshes.push(o);
  });
  const protos = [];
  if (peachMeshes.length) {
    const g = new T.Group();
    peachMeshes.forEach(m => { const c = m.clone(); c.castShadow = true; c.receiveShadow = true; g.add(c); });
    const p = normalizeTreeGroup(g, 5.2);
    if (p) protos.push(p);
  }
  if (goldMeshes.length) {
    [true, false].forEach((keepGt, k) => {
      const g = new T.Group();
      goldMeshes.forEach(m => {
        const sg = splitGeomByZ(m.geometry, -1.0, keepGt);
        if (sg) {
          const nm = new T.Mesh(sg, m.material);
          nm.position.copy(m.position); nm.rotation.copy(m.rotation); nm.scale.copy(m.scale);
          nm.castShadow = true; nm.receiveShadow = true;
          g.add(nm);
        }
      });
      if (g.children.length) {
        const p = normalizeTreeGroup(g, k === 0 ? 6.0 : 5.4);
        if (p) protos.push(p);
      }
    });
  }
  return protos;
}
function plantTaixiTreesFromGLB(protosOrModel) {
  const protos = Array.isArray(protosOrModel) ? protosOrModel : extractTaixiTrees(protosOrModel);
  if (!protos.length) return;
  // Keep the street trees cleanly inside the wide alleyways between expanded shops, clear of eaves and doorways.
  const spots = [
    [ 6.00,  28.0, 1, 1.40, 1.9],
    [-6.00,  52.2, 0, 1.44, 4.1],
    [ 6.00,  82.1, 2, 1.54, 1.1],
    [ 6.00, 114.5, 0, 1.44, 5.2],
    [-6.00, 118.5, 2, 1.54, 3.6],
    [-6.00, 147.5, 1, 1.40, 0.8],
    [ 6.00, 166.6, 0, 1.44, 2.4],
    [ 6.00, 190.0, 1, 1.40, 4.7],
    // 上元灯会商业广场入口两侧与四周环植（随广场整体南移 STREET_EXT）
    [-54.0, 174.0 + STREET_EXT, 0, 1.72, .6],
    [ 54.0, 174.0 + STREET_EXT, 0, 1.72, 2.5],
    [-69.0, 190.0 + STREET_EXT, 1, 1.76, 1.2],
    [ 69.0, 190.0 + STREET_EXT, 2, 1.74, 4.0],
    [-76.5, 214.0 + STREET_EXT, 0, 1.78, 2.1],
    [ 76.5, 214.0 + STREET_EXT, 0, 1.78, 5.1],
    [-76.5, 248.0 + STREET_EXT, 2, 1.76, .9],
    [ 76.5, 248.0 + STREET_EXT, 1, 1.76, 3.3],
    [-76.5, 282.0 + STREET_EXT, 0, 1.78, 1.7],
    [ 76.5, 282.0 + STREET_EXT, 0, 1.78, 4.4],
    [-51.0, 302.0 + STREET_EXT, 1, 1.78, 2.9],
    [ 51.0, 302.0 + STREET_EXT, 2, 1.78, .4],
    [-18.0, 304.0 + STREET_EXT, 0, 1.80, 1.1],
    [ 18.0, 304.0 + STREET_EXT, 0, 1.80, 3.8]
  ];
  spots.forEach(([x, z, idx, sc, rot]) => {
    box(2.48, .32, 2.48, mat('#78756e'), x, .16, z);
    box(2.02, .35, 2.02, mat('#4e3f30'), x, .175, z);
    // 树干中心隐形防穿碰撞柱，避免人物穿过树干
    const trunkCol = box(0.95, 2.2, 0.95, new T.MeshBasicMaterial({ visible: false }), x, 1.1, z);
    trunkCol.visible = true; trunkCol.material.transparent = true; trunkCol.material.opacity = 0; trunkCol.material.depthWrite = false;
    trunkCol.name = '树池护柱';
    trunkCol.userData.skipTimeTint = true;
    registerSolidWalls(trunkCol);
    const tree = protos[idx % protos.length].clone();
    tree.position.set(x, .18, z);
    tree.scale.setScalar(sc);
    tree.rotation.y = rot;
    scene.add(tree);
    registerStatic(tree, null, false);
    groundShadow(scene, x, z, 5.4, 5.4, .38);
  });
}
function placeShangyuanTower() {
  return loadGLB('assets/models/Shangyuan_Lantern_Tower.glb', 'shangyuan_lantern_tower').then(model => {
    const toRm = [];
    model.traverse(o => {
      if (o.isLight) { toRm.push(o); return; }
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    toRm.forEach(l => l.parent && l.parent.remove(l));
    // 等比例 1.5x 同步放大至 2.325 倍（1.55 * 1.50），坐镇上元灯会大广场中央 (0, 0, 241.0 + STREET_EXT)
    model.scale.setScalar(2.325);
    model.position.set(0, 0, 241.0 + STREET_EXT);
    scene.add(model);
    registerStatic(model);
    registerWalkable(model, true);
    registerCameraOccluders(model);
    glbState.lanternTower = true;
    return model;
  });
}
function placeMingGate(url, key, zPos, rotY) {
  return loadGLB(url, key).then(model => {
    const toRm = [];
    const archRoofNodes = [];
    const wallRoofNodes = [];
    let redBeamMat = null, plasterMat = null;
    model.traverse(o => {
      if (o.isLight) { toRm.push(o); return; }
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        const nm = o.name || '';
        if (nm === 'Arch_Roof_soffit') { o.visible = false; return; }
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
          if (!m || m.userData._gatePolished) return;
          m.userData._gatePolished = true;
          const mn = m.name || '';
          if (mn === 'Red_Timber') {
            if (m.color) m.color.setHex(0xd42618); // 明艳饱满故宫正朱红漆（告别发暗褪漆感）
            if (m.emissive) { m.emissive.setHex(0x2c0502); m.emissiveIntensity = 0.24; }
            if (m.roughness !== undefined) m.roughness = 0.34;
            if (m.metalness !== undefined) m.metalness = 0.04;
          } else if (mn === 'Carved_Wood' || mn === 'Dark_Timber') {
            if (m.color) m.color.setHex(0x4b2617);
            if (m.roughness !== undefined) m.roughness = 0.56;
          } else if (mn === 'Antique_Gold') {
            if (m.color) m.color.setHex(0xe2ad3e);
            if (m.metalness !== undefined) m.metalness = 0.68;
            if (m.roughness !== undefined) m.roughness = 0.28;
          } else if (mn === 'Wall_Plaster') {
            if (m.color) m.color.setHex(0xcfc2aa);
            if (m.roughness !== undefined) m.roughness = 0.90;
          } else if (mn === 'Bluestone') {
            if (m.color) m.color.setHex(0x948a78);
          } else if (mn === 'Bluestone_Dark') {
            if (m.color) m.color.setHex(0x6d675c);
          } else if (mn === 'Plaque_Face') {
            if (m.map) m.map = retoneTextureForMing(m.map, 'gate_plaque');
            if (m.color) m.color.setHex(0xffffff);
            if (m.roughness !== undefined) m.roughness = 0.34;
            if (m.metalness !== undefined) m.metalness = 0.16;
          }
          m.needsUpdate = true;
        });
        if (nm === 'Beam_Upper' && o.material) redBeamMat = o.material;
        if (nm === 'Wall_Body_1' && o.material) plasterMat = o.material;
        if (nm.indexOf('Arch_Roof') === 0) archRoofNodes.push(o);
        else if (nm.indexOf('Wall_Roof_') === 0) wallRoofNodes.push(o);
      }
    });
    toRm.forEach(l => l.parent && l.parent.remove(l));

    const archPivot = new T.Group();
    archPivot.position.set(0, 5.54 - 0.15, 0);
    archPivot.scale.set(1, 0.36, 0.68);
    const archShift = new T.Group();
    archShift.position.set(0, -5.54, 0);
    archPivot.add(archShift);
    model.add(archPivot);
    archRoofNodes.forEach(o => archShift.add(o));

    const ridgeBeam = new T.Mesh(
      new T.BoxGeometry(7.56, 0.46, 0.24),
      redBeamMat || new T.MeshStandardMaterial({ color: 0xa63c2c, roughness: 0.50, metalness: 0.0 })
    );
    ridgeBeam.position.set(0, 5.71, 0);
    ridgeBeam.castShadow = true; ridgeBeam.receiveShadow = true;
    model.add(ridgeBeam);

    const wallRoofPivot = new T.Group();
    wallRoofPivot.position.set(0, 3.34 - 0.11, 0);
    wallRoofPivot.scale.set(1, 0.50, 1);
    const wallRoofShift = new T.Group();
    wallRoofShift.position.set(0, -3.34, 0);
    wallRoofPivot.add(wallRoofShift);
    model.add(wallRoofPivot);
    wallRoofNodes.forEach(o => wallRoofShift.add(o));

    const wallSpineGeo = new T.BoxGeometry(5.48, 0.19, 0.24);
    const wallSpineMat = plasterMat || new T.MeshStandardMaterial({ color: 0xe0d8c8, roughness: 0.86, metalness: 0.0 });
    [-6.25, 6.25].forEach(wx => {
      const ws = new T.Mesh(wallSpineGeo, wallSpineMat);
      ws.position.set(wx, 3.315, 0);
      ws.castShadow = true; ws.receiveShadow = true;
      model.add(ws);
    });

    // 1.5x 等比例放大北门与南门，两侧翼墙与朱红门柱全部注册实体防穿碰撞，仅可由中央宽敞门洞进出
    model.scale.setScalar(WORLD_SCALE);
    model.position.set(0, -0.035, zPos);
    if (rotY) model.rotation.y = rotY;
    scene.add(model); // 保留街道尽头的南北门轮廓
    registerWalkable(model);
    registerSolidWalls(model);
    registerCameraOccluders(model);
    glbState[key] = true;
    return model;
  });
}
// 上元灯会广场四间明代商铺（灯笼铺、百货铺、绣织铺、茶饮铺），保持原始色调，1.5x 等比放大并启用双出口与实体墙防穿
function placePlazaStalls() {
  const stalls = (D.extraShops || []).filter(s => s.kind === 'plaza');
  const STALL_HIDE_GROUND = ['整石台基', '台基收边', '青石铺地'];
  return Promise.all(stalls.map(st =>
    loadGLB(encodeURI('assets/models/' + st.file), st.key).then(model => {
      const toRm = [];
      model.traverse(o => {
        if (o.name && STALL_HIDE_GROUND.some(k => o.name.indexOf(k) >= 0)) { o.visible = false; return; }
        if (o.isLight) { toRm.push(o); return; }
        if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
      });
      toRm.forEach(l => l.parent && l.parent.remove(l));
      openBuildingDoors(model, st.id);
      fitShopFurnishings(model, st);
      model.name = 'shop-' + st.id;
      model.scale.setScalar(st.sc);
      model.position.set(st.x, -0.28 * st.sc, st.z);
      model.rotation.y = st.rotY;
      enlargeShop(model, st, 'plaza_model');
      scene.add(model);
      registerStatic(model);
      registerWalkable(model);
      registerSolidWalls(model);
      registerCameraOccluders(model);
      glbState[st.key] = true;
      return model;
    })
  ));
}
const WELL_X = -8.20, WELL_Z = -17.8;
let wellCrank = [], wellSpin = 0, wellSpinTarget = 0;
const INTERACT = { int_well: 'well' };
function placeWellGLB(x, z) {
  return loadGLB('assets/models/int_well.glb').then(model => {
    model.traverse(o => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
      if (o.name === 'int_well_drum' || o.name === 'int_well_crank') wellCrank.push(o);
    });
    model.scale.setScalar(1.38);
    model.position.set(x, 0, z);
    scene.add(model);
    registerSolidWalls(model);
    glbState.well = true;
    model.traverse(o => {
      if (!INTERACT[o.name]) return;
      const c = new T.Box3().setFromObject(o).getCenter(new T.Vector3());
      const hit = new T.Mesh(new T.BoxGeometry(2.2, 3.0, 2.2),
        new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      hit.position.set(c.x, 1.5, c.z); scene.add(hit);
      hit.userData.interactId = o.name;
      wellHits.push(hit);
    });
    return model;
  });
}
const wellHits = [];


/* ================= 昼夜三时辰与明代灯火系统 ================= */
let timeMode = 'day'; // 'day' | 'dusk' | 'night'
let sunLight = null, hemiLight = null, fillLight = null;
let towerGlowTop = null, towerGlowFront = null, playerAuraLight = null;
const streetPointLights = [];
const lanternHaloSprites = [];
const puddleMeshes = [];
const swayingLanterns = [];
const skyTextures = {};
let skyCelestialGroup = null, starField = null, moonGroup = null, duskSunGroup = null;
let _haloTexGold = null, _haloTexRed = null, _puddleTex = null;

const TIME_PRESETS = {
  day: {
    fogColor: 0xcadbe5, fogNear: 100, fogFar: 365, fogNearOv: 300, fogFarOv: 820,
    hemiSky: 0xfff3da, hemiGround: 0x8a7558, hemiInt: 0.55,
    sunColor: 0xffe6b8, sunInt: 0.78, sunOffset: [46, 20, -24],
    fillColor: 0xbfd0d6, fillInt: 0.25,
    exposure: 1.0, envIntensity: 1.0,
    streetLightInt: 0.0, playerAuraInt: 0.0,
    towerTopInt: 1.55, towerFrontInt: 0.95,
    haloOpacity: 0.0, puddleOpacity: 0.0,
    windowEmissive: 0.0, lanternEmissive: 0.0,
    stars: false, moon: false, duskSun: false
  },
  dusk: {
    fogColor: 0xc08c84, fogNear: 90, fogFar: 330, fogNearOv: 260, fogFarOv: 740,
    hemiSky: 0xffb87c, hemiGround: 0x4f3536, hemiInt: 0.46,
    sunColor: 0xff8a3c, sunInt: 0.92, sunOffset: [64, 12.5, 32],
    fillColor: 0x8f76ab, fillInt: 0.24,
    exposure: 0.95, envIntensity: 0.40,
    streetLightInt: 0.95, playerAuraInt: 0.22,
    towerTopInt: 2.15, towerFrontInt: 1.45,
    haloOpacity: 0.34, puddleOpacity: 0.16,
    windowEmissive: 0.58, lanternEmissive: 0.72, redLanternEmissive: 0.68,
    stars: false, moon: false, duskSun: true
  },
  night: {
    fogColor: 0x0b1224, fogNear: 80, fogFar: 300, fogNearOv: 240, fogFarOv: 700,
    hemiSky: 0x2e4678, hemiGround: 0x1d130c, hemiInt: 0.23,
    sunColor: 0x7ea6e4, sunInt: 0.25, sunOffset: [-45, 48, 58],
    fillColor: 0x273961, fillInt: 0.12,
    exposure: 0.96, envIntensity: 0.11,
    streetLightInt: 1.85, playerAuraInt: 0.42,
    towerTopInt: 3.45, towerFrontInt: 2.35,
    haloOpacity: 0.62, puddleOpacity: 0.42,
    windowEmissive: 1.05, lanternEmissive: 1.15, redLanternEmissive: 1.08,
    stars: true, moon: true, duskSun: false
  }
};

function makeRadialGlowTex(innerRgba, midRgba, outerRgba) {
  return makeTex(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.28, midRgba);
    g.addColorStop(0.65, outerRgba);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
}
function ensureGlowTextures() {
  if (!_haloTexGold) _haloTexGold = makeRadialGlowTex('rgba(255,204,102,0.58)', 'rgba(255,152,52,0.34)', 'rgba(220,96,24,0.09)');
  if (!_haloTexRed) _haloTexRed = makeRadialGlowTex('rgba(255,134,58,0.54)', 'rgba(235,76,28,0.32)', 'rgba(185,38,16,0.08)');
  if (!_puddleTex) _puddleTex = makeRadialGlowTex('rgba(255,182,82,0.62)', 'rgba(245,136,48,0.30)', 'rgba(200,90,28,0.07)');
}
function addLanternHalo(x, y, z, scale, warmRed, phase) {
  ensureGlowTextures();
  const matHalo = new T.SpriteMaterial({
    map: warmRed ? _haloTexRed : _haloTexGold,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const sp = new T.Sprite(matHalo);
  sp.position.set(x, y, z);
  sp.scale.set(scale, scale, 1);
  sp.userData.skipTimeTint = true;
  scene.add(sp);
  lanternHaloSprites.push({ sprite: sp, baseScale: scale, phase: phase || 0 });
  return sp;
}
function addGroundLightPuddle(x, z, size) {
  ensureGlowTextures();
  const m = new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.MeshBasicMaterial({
      map: _puddleTex,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.032, z);
  m.userData.skipTimeTint = true;
  scene.add(m);
  puddleMeshes.push(m);
  return m;
}
function buildSkyTextures() {
  skyTextures.day = makeTex(16, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#72ace0'); g.addColorStop(.42, '#bedbf1'); g.addColorStop(1, '#e8eff4');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  skyTextures.dusk = makeTex(16, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, '#362a54');
    g.addColorStop(0.16, '#844456');
    g.addColorStop(0.34, '#d46c40');
    g.addColorStop(0.52, '#f2a14e');
    g.addColorStop(0.76, '#f8cc7c');
    g.addColorStop(1.00, '#e6a35c');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  skyTextures.night = makeTex(16, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, '#040814');
    g.addColorStop(0.32, '#0a142b');
    g.addColorStop(0.62, '#14223e');
    g.addColorStop(0.84, '#21273d');
    g.addColorStop(1.00, '#332828');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
}
function buildCelestials() {
  skyCelestialGroup = new T.Group();
  skyCelestialGroup.userData.skipTimeTint = true;
  scene.add(skyCelestialGroup);

  // 1) 夜空星斗（680 颗微暖与青白星辰）
  const starCount = 680;
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = 0.08 + Math.random() * (Math.PI * 0.42);
    const r = 205 + Math.random() * 28;
    positions[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    positions[i * 3 + 1] = Math.sin(phi) * r + 14;
    positions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
    const tint = Math.random();
    const bright = 0.62 + Math.random() * 0.38;
    if (tint < 0.28) { colors[i * 3] = bright; colors[i * 3 + 1] = bright * 0.90; colors[i * 3 + 2] = bright * 0.72; }
    else if (tint < 0.65) { colors[i * 3] = bright * 0.88; colors[i * 3 + 1] = bright * 0.94; colors[i * 3 + 2] = bright; }
    else { colors[i * 3] = bright; colors[i * 3 + 1] = bright; colors[i * 3 + 2] = bright; }
  }
  const starGeom = new T.BufferGeometry();
  starGeom.setAttribute('position', new T.BufferAttribute(positions, 3));
  starGeom.setAttribute('color', new T.BufferAttribute(colors, 3));
  const starTex = makeRadialGlowTex('rgba(255,255,255,1)', 'rgba(235,244,255,0.6)', 'rgba(180,205,255,0.0)');
  const starMat = new T.PointsMaterial({
    size: 2.6, map: starTex, vertexColors: true, transparent: true, opacity: 0.92,
    depthWrite: false, blending: T.AdditiveBlending, fog: false, sizeAttenuation: true
  });
  starField = new T.Points(starGeom, starMat);
  starField.visible = false;
  starField.userData.skipTimeTint = true;
  skyCelestialGroup.add(starField);

  // 2) 上元明月（悬于京师南天灯楼之上，街景平视即可见整轮满月）
  moonGroup = new T.Group();
  moonGroup.position.set(-28, 52, 182);
  const moonMesh = new T.Mesh(
    new T.SphereGeometry(9.2, 24, 18),
    new T.MeshBasicMaterial({ color: 0xfff3d4, fog: false })
  );
  moonMesh.userData.skipTimeTint = true;
  moonGroup.add(moonMesh);
  const moonHaloTex = makeRadialGlowTex('rgba(255,246,214,0.72)', 'rgba(210,224,255,0.28)', 'rgba(140,170,235,0.06)');
  const moonHalo = new T.Sprite(new T.SpriteMaterial({
    map: moonHaloTex, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, fog: false
  }));
  moonHalo.scale.set(54, 54, 1);
  moonHalo.userData.skipTimeTint = true;
  moonGroup.add(moonHalo);
  moonGroup.visible = false;
  skyCelestialGroup.add(moonGroup);

  // 3) 黄昏落日
  duskSunGroup = new T.Group();
  duskSunGroup.position.set(116, 22, 146);
  const duskSunMesh = new T.Mesh(
    new T.SphereGeometry(11.5, 24, 18),
    new T.MeshBasicMaterial({ color: 0xffd182, fog: false })
  );
  duskSunMesh.userData.skipTimeTint = true;
  duskSunGroup.add(duskSunMesh);
  const duskHaloTex = makeRadialGlowTex('rgba(255,214,132,0.82)', 'rgba(255,142,66,0.36)', 'rgba(220,84,42,0.08)');
  const duskHalo = new T.Sprite(new T.SpriteMaterial({
    map: duskHaloTex, transparent: true, opacity: 0.92, blending: T.AdditiveBlending, depthWrite: false, fog: false
  }));
  duskHalo.scale.set(82, 82, 1);
  duskHalo.userData.skipTimeTint = true;
  duskSunGroup.add(duskHalo);
  duskSunGroup.visible = false;
  skyCelestialGroup.add(duskSunGroup);
}

const LANTERN_MAT_RE = /Ming_Lantern_Glow|Ming_Red_Lantern_Glow|Lantern_Glow|Lantern_Paper|Lantern_Silk|Lantern_Red|Lantern_Body|Lantern_Warm|灯罩|纸灯|暖纸|皮纸|灯笼面|宫灯|litcream|litwarm|litred|litjade|silkshade|lamp_glow/i;
const LANTERN_NODE_RE = /Lantern|灯笼|宫灯|花灯/i;
const LANTERN_EXCLUDE_RE = /Pole|Post|Frame|Rib|Cap|Hook|Tassel|Roof|Bracket|Plinth|Base|Rod|Wire|Rope|灯笼铺|灯柱|灯杆|灯架|灯穗|灯顶|底座|挂钩|支架|彩索/i;
const NON_GLOW_MAT_RE = /Wood|Stone|Gold|Metal|Iron|Brick|Tile|Plaster|Lacquer|Tassel|木|石|金|铁|瓦|墙|漆|穗/i;
const WINDOW_MAT_RE = /Window_Warm_Paper|窗纸|糊纸|明瓦|花窗纸|纸窗/i;
const PLAQUE_GOLD_RE = /Gold_Plaque_Text|匾字|金字/i;

function applyTimeToObject(root, mode) {
  if (!root) return;
  const preset = TIME_PRESETS[mode] || TIME_PRESETS.day;
  const isDay = mode === 'day';
  const visitedMats = new Set();
  root.traverse(o => {
    if (!o.isMesh || !o.material || o.userData.skipTimeTint) return;
    let p = o.parent;
    while (p) { if (p.userData && p.userData.skipTimeTint) return; p = p.parent; }
    const nodeName = (o.name || '') + ' ' + ((o.parent && o.parent.name) || '');
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m || visitedMats.has(m)) continue;
      visitedMats.add(m);
      if (!m.userData._origTime) {
        m.userData._origTime = {
          envMapIntensity: m.envMapIntensity !== undefined ? m.envMapIntensity : 1.0,
          hasEmissive: !!m.emissive,
          emissiveHex: m.emissive ? m.emissive.getHex() : 0,
          emissiveIntensity: m.emissiveIntensity !== undefined ? m.emissiveIntensity : 1.0,
          colorHex: m.color ? m.color.getHex() : 0xffffff
        };
      }
      const orig = m.userData._origTime;
      if (m.userData._groundPlaque) {
        if (m.color) m.color.setHex(isDay ? orig.colorHex : (mode === 'night' ? 0xc2ab88 : 0xead8bc));
        continue;
      }
      if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) {
        m.envMapIntensity = isDay ? orig.envMapIntensity : (orig.envMapIntensity * preset.envIntensity);
      }
      if (!orig.hasEmissive) continue;
      if (isDay) {
        m.emissive.setHex(orig.emissiveHex);
        m.emissiveIntensity = orig.emissiveIntensity;
        continue;
      }
      const mName = m.name || '';
      const isLantern = LANTERN_MAT_RE.test(mName) ||
        (LANTERN_NODE_RE.test(nodeName) && !LANTERN_EXCLUDE_RE.test(nodeName) && !NON_GLOW_MAT_RE.test(mName));
      const isWindow = !isLantern && (WINDOW_MAT_RE.test(mName) || WINDOW_MAT_RE.test(nodeName));
      const isPlaqueGold = !isLantern && !isWindow && PLAQUE_GOLD_RE.test(mName);
      if (isLantern) {
        const isRed = /Red|红/i.test(mName) || mName === 'Ming_Red_Lantern_Glow';
        m.emissive.setHex(isRed ? 0xd93814 : 0xff9826);
        m.emissiveIntensity = isRed ? (preset.redLanternEmissive || preset.lanternEmissive) : preset.lanternEmissive;
      } else if (isWindow) {
        m.emissive.setHex(0xffb454);
        m.emissiveIntensity = preset.windowEmissive;
      } else if (isPlaqueGold) {
        m.emissive.setHex(0xffc966);
        m.emissiveIntensity = mode === 'night' ? 0.34 : 0.14;
      } else if (orig.emissiveHex !== 0) {
        const r = ((orig.emissiveHex >> 16) & 255) / 255;
        const b = (orig.emissiveHex & 255) / 255;
        m.emissive.setHex(orig.emissiveHex);
        if (r > b + 0.12 && r > 0.35) {
          m.emissiveIntensity = orig.emissiveIntensity * (mode === 'night' ? 1.85 : 1.35);
        } else {
          m.emissiveIntensity = orig.emissiveIntensity * (mode === 'night' ? 0.22 : 0.60);
        }
      } else {
        m.emissive.setHex(0);
        m.emissiveIntensity = orig.emissiveIntensity;
      }
    }
  });
}

function setTimeMode(forceMode) {
  const order = ['day', 'dusk', 'night'];
  const next = (forceMode && TIME_PRESETS[forceMode]) ? forceMode : order[(order.indexOf(timeMode) + 1) % order.length];
  timeMode = next;
  const p = TIME_PRESETS[timeMode];
  document.body.dataset.time = timeMode;
  document.querySelectorAll('#timeSwitch .vs-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.time === timeMode);
  });
  if (!scene) return;
  if (skyTextures[timeMode]) scene.background = skyTextures[timeMode];
  if (scene.fog) scene.fog.color.setHex(p.fogColor);
  if (hemiLight) {
    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiInt;
  }
  if (sunLight) {
    sunLight.color.setHex(p.sunColor);
    sunLight.intensity = p.sunInt;
    if (player) {
      followSun(p.sunOffset);
      renderer.shadowMap.needsUpdate = true;
    }
  }
  if (fillLight) {
    fillLight.color.setHex(p.fillColor);
    fillLight.intensity = p.fillInt;
  }
  if (renderer) renderer.toneMappingExposure = p.exposure;
  streetPointLights.forEach(l => { l.intensity = p.streetLightInt; });
  updateStreetLights();
  if (playerAuraLight) {
    playerAuraLight.intensity = p.playerAuraInt;
    playerAuraLight.visible = p.playerAuraInt > 0;
  }
  if (towerGlowTop) towerGlowTop.intensity = p.towerTopInt;
  if (towerGlowFront) towerGlowFront.intensity = p.towerFrontInt;
  if (starField) starField.visible = p.stars;
  if (moonGroup) moonGroup.visible = p.moon;
  if (duskSunGroup) duskSunGroup.visible = p.duskSun;
  lanternHaloSprites.forEach(h => {
    h.sprite.material.opacity = p.haloOpacity;
    h.sprite.visible = p.haloOpacity > 0.01;
  });
  puddleMeshes.forEach(pm => {
    pm.material.opacity = p.puddleOpacity;
    pm.visible = p.puddleOpacity > 0.01;
  });
  applyTimeToObject(scene, timeMode);
}

// 1.5x 等比放大明代高杆六角宫灯柱与全街连贯过街/顺街/广场彩索花灯网
function placeMingLanternSystem() {
  const lanternRoot = new T.Group();
  lanternRoot.name = 'ming-lantern-system';
  scene.add(lanternRoot);

  const POST_SC = WORLD_SCALE;
  const STREET_X = 9.15; // 6.10 * 1.50，严格位于全部商铺最外挑檐外侧，不挡门洞不踩台阶
  const ANCHOR_Y = 4.72 * POST_SC; // 7.08m
  const PLAZA_SC = 1.725; // 1.15 * 1.50
  const PLAZA_ANCHOR_Y = 4.72 * PLAZA_SC; // 8.142m
  const streetZ = [-20.0, 3.8, 34.5, 62.5, 92.5, 123.5, 155.5, 198.5, 226.2];
  const plazaPts = [
    [-15.3, 170.5 + STREET_EXT], [15.3, 170.5 + STREET_EXT], [-57.0, 169.0 + STREET_EXT], [57.0, 169.0 + STREET_EXT],
    [-81.0, 196.0 + STREET_EXT], [81.0, 196.0 + STREET_EXT], [-81.0, 232.0 + STREET_EXT], [81.0, 232.0 + STREET_EXT],
    [-81.0, 268.0 + STREET_EXT], [81.0, 268.0 + STREET_EXT], [-81.0, 301.0 + STREET_EXT], [81.0, 301.0 + STREET_EXT],
    [-45.0, 308.5 + STREET_EXT], [45.0, 308.5 + STREET_EXT], [0, 308.5 + STREET_EXT]
  ];
  const streetTreeSpots = [
    [6.00, 28.0], [-6.00, 52.2], [6.00, 82.1], [6.00, 114.5], [-6.00, 118.5], [-6.00, 147.5], [6.00, 166.6], [6.00, 190.0]
  ];

  // 北门(z=-24.0)与南门(z=166.0+STREET_EXT)门楼双灯笼光晕、门洞暖地光及门柱系绳古铜环（x = ±4.875, y = 7.08）
  const gateRingMat = new T.MeshStandardMaterial({ color: 0xc9963a, roughness: 0.34, metalness: 0.72 });
  [-24.0, 166.0 + STREET_EXT].forEach((gz, gi) => {
    [-3.72, 3.72].forEach((gx, si) => {
      addLanternHalo(gx, 5.48, gz, 3.65, true, gi * 2.1 + si * 1.4);
    });
    addGroundLightPuddle(0, gz, 13.2);
    [-4.875, 4.875].forEach(px => {
      const collar = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.18, 12), gateRingMat);
      collar.position.set(px, ANCHOR_Y, gz);
      lanternRoot.add(collar);
    });
  });

  const streetPostPromise = loadGLB('assets/models/Ming_Street_Lantern.glb', 'ming_street_lantern').then(proto => {
    const posts = [];
    proto.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    streetZ.forEach((z, zi) => {
      [-1, 1].forEach((s, si) => {
        const x = s * STREET_X;
        const post = proto.clone();
        post.position.set(x, 0, z);
        post.rotation.y = s < 0 ? 0 : Math.PI;
        post.scale.setScalar(POST_SC);
        lanternRoot.add(post);
        posts.push(post);
        registerSolidWalls(post);
        groundShadow(scene, x, z, 2.15, 2.15, .42);
        const lx = x - s * 0.68 * POST_SC;
        addLanternHalo(lx, 2.85 * POST_SC, z, 3.85, false, zi * 1.3 + si * 2.2);
        addGroundLightPuddle(x - s * 1.3, z, 10.5);
      });
    });
    plazaPts.forEach(([x, z], pi) => {
      const sc = PLAZA_SC;
      const dx = 0 - x, dz = (241.0 + STREET_EXT) - z;
      const rotY = Math.atan2(-dz, dx);
      const post = proto.clone();
      post.position.set(x, 0, z);
      post.rotation.y = rotY;
      post.scale.setScalar(sc);
      lanternRoot.add(post);
      posts.push(post);
      registerSolidWalls(post);
      groundShadow(scene, x, z, 2.45, 2.45, .42);
      const lx = x + Math.cos(rotY) * 0.68 * sc;
      const lz = z - Math.sin(rotY) * 0.68 * sc;
      addLanternHalo(lx, 2.85 * sc, lz, 4.4, false, pi * 0.9 + 0.6);
      addGroundLightPuddle(lx, lz, 12.0);
    });
    batchLamps(posts, false);
    glbState.mingStreetLantern = true;
    applyTimeToObject(lanternRoot, timeMode);
    setTimeMode(timeMode);
  });

  const hangingPromise = loadGLB('assets/models/Ming_Hanging_Lantern.glb', 'ming_hanging_lantern').then(proto => {
    proto.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    const ropeMat = new T.MeshStandardMaterial({ color: 0x38110c, roughness: 0.92, metalness: 0.0 });
    let spanIdx = 0;

    function addAnchoredFestoon(pA, pB, sag, tList, scList, avoidTrees) {
      const mid = new T.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
      mid.y -= sag * 2.0;
      const curve = new T.QuadraticBezierCurve3(pA, mid, pB);
      const rope = new T.Mesh(new T.TubeGeometry(curve, 24, 0.035, 6, false), ropeMat);
      lanternRoot.add(rope);

      const curSpan = spanIdx++;
      tList.forEach((u, ui) => {
        const pt = curve.getPoint(u);
        if (avoidTrees && streetTreeSpots.some(([tx, tz]) => Math.hypot(pt.x - tx, pt.z - tz) < 2.35)) return;
        const scBase = Array.isArray(scList) ? scList[ui] : scList;
        const sc = scBase * 1.45;
        const lObj = proto.clone();
        lObj.position.copy(pt);
        lObj.scale.setScalar(sc);
        lanternRoot.add(lObj);
        const phase = curSpan * 1.31 + ui * 1.17;
        swayingLanterns.push({ obj: lObj, phase, amp: 0.032 + (ui === Math.floor(tList.length / 2) ? 0.010 : 0) });
        addLanternHalo(pt.x, pt.y - 0.47 * sc, pt.z, 1.95 * sc, true, phase);
      });
    }

    streetZ.forEach(z => {
      addAnchoredFestoon(
        new T.Vector3(-(STREET_X - 0.21), ANCHOR_Y, z),
        new T.Vector3(+(STREET_X - 0.21), ANCHOR_Y, z),
        0.50,
        [0.14, 0.32, 0.50, 0.68, 0.86],
        [0.88, 0.96, 1.06, 0.96, 0.88],
        false
      );
    });

    [-1, 1].forEach(s => {
      const x = s * STREET_X;
      for (let i = 0; i < streetZ.length - 1; i++) {
        addAnchoredFestoon(
          new T.Vector3(x, ANCHOR_Y, streetZ[i] + 0.19),
          new T.Vector3(x, ANCHOR_Y, streetZ[i + 1] - 0.19),
          0.33,
          [0.26, 0.50, 0.74],
          0.76,
          true
        );
      }
      addAnchoredFestoon(
        new T.Vector3(s * 4.875, ANCHOR_Y, -23.92),
        new T.Vector3(x, ANCHOR_Y, streetZ[0] - 0.18),
        0.24,
        [0.50],
        0.86,
        false
      );
      addAnchoredFestoon(
        new T.Vector3(x, ANCHOR_Y, streetZ[streetZ.length - 1] + 0.18),
        new T.Vector3(s * 4.875, ANCHOR_Y, 165.92 + STREET_EXT),
        0.26,
        [0.50],
        0.86,
        false
      );
    });

    [-1, 1].forEach(s => {
      addAnchoredFestoon(
        new T.Vector3(s * 4.875, ANCHOR_Y, 166.08 + STREET_EXT),
        new T.Vector3(s * 15.3, PLAZA_ANCHOR_Y, 170.5 + STREET_EXT),
        0.36,
        [0.32, 0.66],
        0.88,
        false
      );
    });
    addAnchoredFestoon(
      new T.Vector3(-15.3, PLAZA_ANCHOR_Y, 170.5 + STREET_EXT),
      new T.Vector3(15.3, PLAZA_ANCHOR_Y, 170.5 + STREET_EXT),
      0.62,
      [0.14, 0.32, 0.50, 0.68, 0.86],
      [0.92, 1.00, 1.12, 1.00, 0.92],
      false
    );
    const plazaLeftChain = [[-15.3, 170.5 + STREET_EXT], [-57, 169.0 + STREET_EXT], [-81, 196.0 + STREET_EXT], [-81, 232.0 + STREET_EXT], [-81, 268.0 + STREET_EXT], [-81, 301.0 + STREET_EXT], [-45, 308.5 + STREET_EXT], [0, 308.5 + STREET_EXT]];
    const plazaRightChain = [[15.3, 170.5 + STREET_EXT], [57, 169.0 + STREET_EXT], [81, 196.0 + STREET_EXT], [81, 232.0 + STREET_EXT], [81, 268.0 + STREET_EXT], [81, 301.0 + STREET_EXT], [45, 308.5 + STREET_EXT], [0, 308.5 + STREET_EXT]];
    [plazaLeftChain, plazaRightChain].forEach(chain => {
      for (let i = 0; i < chain.length - 1; i++) {
        const [ax, az] = chain[i], [bx, bz] = chain[i + 1];
        addAnchoredFestoon(
          new T.Vector3(ax, PLAZA_ANCHOR_Y, az),
          new T.Vector3(bx, PLAZA_ANCHOR_Y, bz),
          0.62,
          [0.24, 0.50, 0.76],
          0.92,
          false
        );
      }
    });

    batchLamps(swayingLanterns.map(s => s.obj), true);
    glbState.mingHangingLantern = true;
    applyTimeToObject(lanternRoot, timeMode);
    setTimeMode(timeMode);
  });

  return Promise.all([streetPostPromise, hangingPromise]);
}

let renderScale = 1;
function resizeStreet() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(renderScale * Math.min(devicePixelRatio, 1, Math.sqrt(1600000 / (innerWidth * innerHeight))));
  renderer.setSize(innerWidth, innerHeight);
}

function buildStreet() {
  scene = new T.Scene();
  scene.matrixAutoUpdate = false;
  buildSkyTextures();
  scene.background = skyTextures.day;
  scene.fog = new T.Fog(TIME_PRESETS.day.fogColor, TIME_PRESETS.day.fogNear, TIME_PRESETS.day.fogFar);

  camera = new T.PerspectiveCamera(58, innerWidth / innerHeight, .12, 920);

  hemiLight = new T.HemisphereLight(0xfff3da, 0x8a7558, .55);
  scene.add(hemiLight);
  const sun = new T.DirectionalLight(0xffe6b8, .78); sun.position.set(46, 20, -24); scene.add(sun);
  sun.castShadow = true;
  sunLight = sun; scene.add(sun.target);
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera; sc.left = -28; sc.right = 28; sc.top = 28; sc.bottom = -28; sc.near = 1; sc.far = 145;
  sun.shadow.bias = -0.0006;
  fillLight = new T.DirectionalLight(0xbfd0d6, .25); fillLight.position.set(-28, 24, 58); scene.add(fillLight);

  buildCelestials();

  [[-3.9, 6.0, -10], [3.9, 6.0, 22], [-3.9, 6.0, 56], [3.9, 6.0, 90], [-3.9, 6.0, 124], [3.9, 6.0, 158], [-3.9, 6.0, 192], [0, 6.5, 222]].forEach(([lx, ly, lz]) => {
    const pl = new T.PointLight(0xff9438, 0, 36, 1.75);
    pl.position.set(lx, ly, lz);
    pl.visible = false;
    scene.add(pl);
    streetPointLights.push(pl);
  });
  playerAuraLight = new T.PointLight(0xffbe6d, 0, 18, 1.6);
  playerAuraLight.position.set(0, 2.3, -34.0);
  playerAuraLight.visible = false;
  scene.add(playerAuraLight);

  const makeSlabTex = (rx, ry) => {
    let tex;
    glbLoads.push(new Promise((resolve, reject) => {
      tex = new T.TextureLoader().load(encodeURI('assets/images/第二章/street_stone_tile.jpg'), resolve, undefined, reject);
    }));
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(rx, ry);
    if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding;
    return tex;
  };
  const groundTex = makeSlabTex(92, 112);
  const roadTex = makeSlabTex(4.6, 62);
  const plazaTex = makeSlabTex(36, 30);
  const ground = new T.Mesh(new T.PlaneGeometry(760, 940), new T.MeshLambertMaterial({ color: 0xe6e2d8, map: groundTex }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -.02, 165); ground.receiveShadow = true; scene.add(ground);
  // 1.5x 等比加宽并南延主街青石路面（宽 22.5 米，北延至 z = -66 衔接北门外开场，南达南门 z = 232.0）
  const road = new T.Mesh(new T.PlaneGeometry(22.5, 236 + STREET_EXT), new T.MeshLambertMaterial({ color: 0xf4f1ea, map: roadTex }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, .01, 52 + STREET_EXT * 0.5); road.receiveShadow = true; scene.add(road);
  [-11.4, 11.4].forEach(x => box(.46, .30, 182 + STREET_EXT, mat('#6a665d'), x, .13, 71.0 + STREET_EXT * 0.5));

  // 1.5x 等比放大上元灯会商业广场（随主街南移至 z = 232.0..380.0，宽 174 米）
  const plaza = new T.Mesh(new T.PlaneGeometry(174, 148), new T.MeshLambertMaterial({ color: 0xf6f0e4, map: plazaTex }));
  plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, .015, 240.0 + STREET_EXT); plaza.receiveShadow = true; scene.add(plaza);
  box(174.6, .34, .64, mat('#6a665d'), 0, .16, 314.0 + STREET_EXT);
  [-87, 87].forEach(x => box(.64, .34, 148, mat('#6a665d'), x, .16, 240.0 + STREET_EXT));
  [-51.0, 51.0].forEach(x => box(72.0, .34, .64, mat('#6a665d'), x, .16, 166.0 + STREET_EXT));
  towerGlowTop = new T.PointLight(0xffc266, 1.55, 132); towerGlowTop.position.set(0, 27, 241.0 + STREET_EXT); scene.add(towerGlowTop);
  towerGlowFront = new T.PointLight(0xffb454, 0.95, 92); towerGlowFront.position.set(0, 11.2, 199.0 + STREET_EXT); scene.add(towerGlowFront);
  buildingLoads.push(placeShangyuanTower());
  buildingLoads.push(placePlazaStalls());
  // 1.5x 等比放大北门（z = -24.0）与南门（z = 166.0 + STREET_EXT）
  glbLoads.push(placeMingGate('assets/models/North_Gate.glb?v=20261123aa', 'north_gate', -24.0, 0));
  glbLoads.push(placeMingGate('assets/models/South_Gate.glb?v=20261123aa', 'south_gate', 166.0 + STREET_EXT, 0));
  glbLoads.push(placeMingLanternSystem());

  for (let z = -15; z <= 156 + STREET_EXT; z += 10.5) box(22.2, .014, .30, mat('#6e6a61'), 0, .03, z);

  D.shops.forEach(cfg => makeBuilding(cfg, true));
  (D.extraShops || []).forEach(cfg => {
    if (cfg.kind === 'street') {
      makeBuilding(cfg, true);
      if (cfg.glb) {
        buildingLoads.push(placeShopGLB(cfg));
      }
    } else if (cfg.kind === 'plaza') {
      const doorX = cfg.x + Math.sin(cfg.rotY) * (3.45 * cfg.sc);
      const doorZ = cfg.z + Math.cos(cfg.rotY) * (3.45 * cfg.sc);
      addDoorGroundPlaque(cfg, doorX, doorZ, cfg.rotY);
    } else if (cfg.kind === 'gate') {
      addDoorGroundPlaque(cfg, cfg.doorX || 0, cfg.doorZ || cfg.z, cfg.rotY !== undefined ? cfg.rotY : Math.PI);
    }
  });

  // 竹纹袍路人沿北门与南门之间往返，实例共用模型几何与材质。
  walkerLoads.push(loadGLB('assets/models/Bamboo_Robe_Chibi.glb', 'bamboo_robe_chibi').then(prototype => {
    prototype.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    for (let i = 0; i < 1; i++) {
      const person = prototype.clone(true);
      person.updateMatrixWorld(true);
      const bounds = new T.Box3().setFromObject(person);
      person.scale.multiplyScalar(WALKER_HEIGHT / Math.max(.01, bounds.max.y - bounds.min.y));
      person.updateMatrixWorld(true);
      person.position.y -= new T.Box3().setFromObject(person).min.y;
      const limbs = buildBambooWalkerLimbs(person);
      const x = [-3.6, -1.8, 0, 1.8, 3.6][i % 5];
      const z = -16 + i * 18 + (i >= 3 ? 18 : 0);
      person.position.x = x; person.position.z = z;
      scene.add(person);
      const sh = groundShadow(scene, x, z, 1.02, .88, .55);
      walkers.push({ obj: person, sh, x, z, dir: i % 2 ? -1 : 1, speed: 1.35 + (i % 3) * .18, phase: i * 1.3, limbs, baseY: person.position.y });
    }
  }));
  walkerLoads.push(loadGLB('assets/models/peony-fan-walker.glb', 'peony_fan_walker').then(person => {
    person.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    person.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(person);
    person.scale.multiplyScalar(PEONY_WALKER_HEIGHT / Math.max(.01, bounds.max.y - bounds.min.y));
    person.updateMatrixWorld(true);
    person.position.y -= new T.Box3().setFromObject(person).min.y;
    const mixer = new T.AnimationMixer(person);
    if (person.userData.walkClip) mixer.clipAction(person.userData.walkClip).play();
    const x = .8, z = 38;
    person.position.x = x; person.position.z = z;
    scene.add(person);
    const sh = groundShadow(scene, x, z, 1.02, .88, .55);
    walkers.push({ obj: person, sh, x, z, dir: 1, speed: 1.45, phase: 0, limbs: [], mixer, baseY: person.position.y });
  }));
  walkerLoads.push(loadGLB('assets/models/Changan_Chibi.glb', 'changan_chibi').then(person => {
    person.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    person.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(person);
    person.scale.multiplyScalar(WALKER_HEIGHT / Math.max(.01, bounds.max.y - bounds.min.y));
    person.updateMatrixWorld(true);
    person.position.y -= new T.Box3().setFromObject(person).min.y;
    const limbs = buildBambooWalkerLimbs(person);
    const x = 2.7, z = 146;
    person.position.x = x; person.position.z = z;
    scene.add(person);
    const sh = groundShadow(scene, x, z, 1.02, .88, .55);
    walkers.push({ obj: person, sh, x, z, dir: -1, speed: 1.52, phase: 2.1, limbs, baseY: person.position.y });
  }));
  walkerLoads.push(loadGLB('assets/models/Apricot_Chibi.glb', 'apricot_chibi').then(person => {
    person.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    person.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(person);
    person.scale.multiplyScalar(WALKER_HEIGHT / Math.max(.01, bounds.max.y - bounds.min.y));
    person.updateMatrixWorld(true);
    person.position.y -= new T.Box3().setFromObject(person).min.y;
    const limbs = buildApricotWalkerLimbs(person);
    const x = -2.7, z = 128;
    person.position.x = x; person.position.z = z;
    scene.add(person);
    const sh = groundShadow(scene, x, z, 1.02, .88, .55);
    walkers.push({ obj: person, sh, x, z, dir: -1, speed: 1.4, phase: 3.2, limbs, baseY: person.position.y });
  }));
  walkerLoads.push(loadGLB('assets/models/BrownHairYouth.glb', 'brown_hair_youth').then(person => {
    person.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    person.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(person);
    person.scale.multiplyScalar(WALKER_HEIGHT / Math.max(.01, bounds.max.y - bounds.min.y));
    person.updateMatrixWorld(true);
    person.position.y -= new T.Box3().setFromObject(person).min.y;
    const limbs = buildYouthWalkerLimbs(person);
    const x = -2.7, z = 110;
    person.position.x = x; person.position.z = z;
    scene.add(person);
    const sh = groundShadow(scene, x, z, 1.02, .88, .55);
    walkers.push({ obj: person, sh, x, z, dir: 1, speed: 1.48, phase: 4.1, limbs, baseY: person.position.y });
  }));
  walkerLoads.push(loadGLB('assets/models/Zhuyue_Chibi.glb', 'zhuyue_chibi').then(person => {
    person.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    person.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(person);
    person.scale.multiplyScalar(WALKER_HEIGHT / Math.max(.01, bounds.max.y - bounds.min.y));
    person.updateMatrixWorld(true);
    person.position.y -= new T.Box3().setFromObject(person).min.y;
    const limbs = buildZhuyueWalkerLimbs(person);
    const x = 2.7, z = 92;
    person.position.x = x; person.position.z = z;
    scene.add(person);
    const sh = groundShadow(scene, x, z, 1.02, .88, .55);
    walkers.push({ obj: person, sh, x, z, dir: -1, speed: 1.42, phase: 5.0, limbs, baseY: person.position.y });
  }));
  walkerLoads.push(loadGLB('assets/models/Qingzhi_Chibi.glb', 'qingzhi_chibi').then(person => {
    person.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    person.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(person);
    person.scale.multiplyScalar(WALKER_HEIGHT / Math.max(.01, bounds.max.y - bounds.min.y));
    person.updateMatrixWorld(true);
    person.position.y -= new T.Box3().setFromObject(person).min.y;
    const limbs = buildQingzhiWalkerLimbs(person);
    const x = -2.7, z = 74;
    person.position.x = x; person.position.z = z;
    scene.add(person);
    const sh = groundShadow(scene, x, z, 1.02, .88, .55);
    walkers.push({ obj: person, sh, x, z, dir: 1, speed: 1.46, phase: 5.7, limbs, baseY: person.position.y });
  }));
  walkerLoads.push(loadGLB('assets/models/RedRobeWalker.glb', 'red_robe_walker').then(person => {
    person.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    person.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(person);
    person.scale.multiplyScalar(WALKER_HEIGHT / Math.max(.01, bounds.max.y - bounds.min.y));
    person.updateMatrixWorld(true);
    person.position.y -= new T.Box3().setFromObject(person).min.y;
    const limbs = buildRedRobeWalkerLimbs(person);
    const x = 2.7, z = 56;
    person.position.x = x; person.position.z = z;
    scene.add(person);
    const sh = groundShadow(scene, x, z, 1.02, .88, .55);
    walkers.push({ obj: person, sh, x, z, dir: -1, speed: 1.44, phase: 6.4, limbs, baseY: person.position.y });
  }));
  walkerLoads.push(loadGLB('assets/models/BlueRobeWalker.glb', 'blue_robe_walker').then(person => {
    person.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    person.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(person);
    person.scale.multiplyScalar(WALKER_HEIGHT / Math.max(.01, bounds.max.y - bounds.min.y));
    person.updateMatrixWorld(true);
    person.position.y -= new T.Box3().setFromObject(person).min.y;
    const limbs = buildBlueRobeWalkerLimbs(person);
    const x = 0, z = 20;
    person.position.x = x; person.position.z = z;
    scene.add(person);
    const sh = groundShadow(scene, x, z, 1.02, .88, .55);
    walkers.push({ obj: person, sh, x, z, dir: 1, speed: 1.5, phase: 7.1, limbs, baseY: person.position.y });
  }));
  walkerLoads.push(loadGLB('assets/models/LavenderHanfuWalker.glb', 'lavender_hanfu_walker').then(person => {
    person.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    person.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(person);
    person.scale.multiplyScalar(WALKER_HEIGHT / Math.max(.01, bounds.max.y - bounds.min.y));
    person.updateMatrixWorld(true);
    person.position.y -= new T.Box3().setFromObject(person).min.y;
    const limbs = buildLavenderWalkerLimbs(person);
    const x = -1.8, z = 2;
    person.position.x = x; person.position.z = z;
    scene.add(person);
    const sh = groundShadow(scene, x, z, 1.02, .88, .55);
    walkers.push({ obj: person, sh, x, z, dir: -1, speed: 1.42, phase: 7.8, limbs, baseY: person.position.y });
  }));

  // 主角：开场立于北门外正中（z = -34.0），身高约 1.70 米，在 1.5x 宏大场景中清晰醒目且进出各店门洞从容自如
  player = new T.Group();
  player.position.set(0, 0, -34.0);
  player.rotation.y = 0;
  scene.add(player);
  glbLoads.push(loadGLB('assets/models/RedCourt_Chibi.glb', 'redcourt_chibi').then(model => {
    const toRm = [];
    model.traverse(o => {
      if (o.isLight) { toRm.push(o); return; }
      if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; }
    });
    toRm.forEach(l => l.parent && l.parent.remove(l));
    model.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(model);
    const h = Math.max(0.01, box.max.y - box.min.y);
    model.scale.multiplyScalar(PLAYER_HEIGHT / h);
    model.updateMatrixWorld(true);
    const box2 = new T.Box3().setFromObject(model);
    const baseY = -box2.min.y;
    model.position.y += baseY;
    model.updateMatrixWorld(true);
    player.userData.limbs = buildLimbPivots(model);
    const avatar = new T.Group();
    avatar.add(model);
    player.add(avatar);
    player.userData.avatar = avatar;
    player.userData.glbModel = model;
    player.userData.glbBaseY = model.position.y;
    glbState.player = true;
  }));
  playerShadow = groundShadow(scene, 0, -34.0, 0.96, 0.80, .85);
  camera.position.set(0, 3.40, -39.85);

  scene.updateMatrixWorld(true);

  raycaster = new T.Raycaster(); ndc = new T.Vector2();
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  resizeStreet();
  if (T.sRGBEncoding) renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();paused = true;
    window.__GAME_BOOT__.fail('三维画面暂时中断。请关闭其他游戏页面，再点击下方重新打开。');
  });
  viewport.appendChild(renderer.domElement);
}
function loadStreetLight() {
  const pmrem = new T.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  return new Promise((resolve, reject) => {
    new T.RGBELoader().setDataType(T.HalfFloatType).load(
      assetURL('wide_street_hdr', 'assets/hdri/wide_street_01_2k.hdr'), resolve, undefined, reject);
  }).then(tex => {
    scene.environment = pmrem.fromEquirectangular(tex).texture;
    tex.dispose(); pmrem.dispose();
  });
}

const tagEls = [];
const tagElMap = new Map();
function makeTags() {
  const wrap = $('shopTags');
  allShops().forEach(s => {
    const d = document.createElement('div');
    d.className = 'shop-tag' + (s.core ? ' core-tag' : '');
    d.dataset.shopId = s.id;
    d.innerHTML = '<b>' + s.name + '</b><span>' + (s.core ? '主线 · 点击进入' : '点击进店探索') + '</span>';
    d.addEventListener('click', () => enterShop(s.id));
    wrap.appendChild(d);
    tagEls.push(d);
    tagElMap.set(s.id, d);
  });
}
function refreshTagState(id) {
  const s = allShops().find(item => item.id === id);
  const el = tagElMap.get(id);
  if (s && el) {
    const done = explored.has(id);
    el.classList.toggle('visited-tag', done);
    const sp = el.querySelector('span');
    if (sp) sp.textContent = done ? '✓ 已探索 · 再次进入' : (s.core ? '主线 · 点击进入' : '点击进店探索');
  }
  const gp = groundPlaques.find(g => g.id === id);
  if (gp) {
    if (gp.mat.map) gp.mat.map.dispose();
    gp.mat.map = makeGroundPlaqueTex(gp.cfg, explored.has(id));
    gp.mat.needsUpdate = true;
  }
}
function updateTags() {
  const tmp = new T.Vector3(), list = [];
  hitSpots.forEach(s => {
    const el = tagElMap.get(s.id);
    if (!el) return;
    tmp.copy(s.pos); tmp.y = 0.28;
    const camD = camera.position.distanceTo(tmp);
    tmp.project(camera);
    const dist = Math.hypot(s.pos.x - player.position.x, s.pos.z - player.position.z);
    if (tmp.z > 1 || dist > 34 || Math.abs(tmp.x) > 1.03 || Math.abs(tmp.y) > 1.03) {
      el.style.display = 'none'; return;
    }
    list.push({ el, dist, camD, core: s.core,
      x: (tmp.x * .5 + .5) * innerWidth,
      y: (-tmp.y * .5 + .5) * innerHeight });
  });
  list.sort((a, b) => a.dist - b.dist);
  const placed = [];
  list.forEach(o => {
    o.el.classList.remove('ov-tag');
    if (placed.length >= 6 || placed.some(p => Math.abs(p.x - o.x) < 118 && Math.abs(p.y - o.y) < 46)) {
      o.el.style.display = 'none'; return;
    }
    placed.push(o);
    const sc = clamp(12.0 / Math.max(7.5, o.camD), 0.74, 1.0);
    const x = o.dist < 7.2 ? clamp(o.x, 72, innerWidth - 72) : o.x;
    const y = clamp(o.y, 148, innerHeight - 88);
    o.el.style.display = 'block';
    o.el.style.left = x + 'px'; o.el.style.top = y + 'px';
    o.el.style.transform = 'translate(-50%,-100%) scale(' + sc.toFixed(3) + ')';
    o.el.style.opacity = String(clamp(1.06 - (o.dist - 14) / 24, .72, 1));
    o.el.classList.toggle('near', o.dist < 6.4);
  });
}

let waypointText = '';
function gotoNext() {
  if (phase !== 'street') return;
  let target = null;
  for (const s of D.shops) if (!visited.has(s.id)) { target = s; break; }
  if (!target) return;
  const spot = hitSpots.find(h => h.id === target.id);
  if (!spot) return;
  autoTarget = [
    { x: 0, z: player.position.z },
    { x: 0, z: spot.pos.z },
    { x: spot.pos.x - Math.sign(spot.pos.x) * 1.2, z: spot.pos.z }
  ];
}
function updateGuide(t) {
  let target = null;
  for (const s of D.shops) if (!visited.has(s.id)) { target = s; break; }
  const spot = target ? hitSpots.find(h => h.id === target.id) : null;
  doorRings.forEach(r => {
    const on = target && r.id === target.id;
    const want = on ? .55 + Math.sin(t * 2.6) * .16 : 0;
    r.mesh.material.opacity += (want - r.mesh.material.opacity) * .1;
    r.mesh.scale.setScalar(on ? 1 + Math.sin(t * 2.6) * .045 : 1);
  });
  const el = $('waypoint');
  if (!spot) { el.classList.add('hidden'); waypointText = ''; return; }
  const dz = spot.pos.z - player.position.z;
  const dist = Math.round(Math.hypot(spot.pos.x - player.position.x, dz));
  const dir = Math.abs(dz) < 3.6 ? '就在身侧' : (dz > 0 ? '沿街向前' : '沿街往回');
  const side = spot.pos.x < 0 ? '左' : '右';
  const html = '<b>下一站 · ' + target.name + '</b><span>' + dir + ' · ' + side + '侧 · 约 ' + dist + ' 步</span>';
  if (html !== waypointText) { el.innerHTML = html; waypointText = html; }
  el.classList.remove('hidden');
}

// 洛克王国式三段防穿模弹簧臂检测：① 室内屋顶自动压角贴随；② 5 束双向视锥触须射线防穿墙；③ 视线残余遮挡柔化保底
const WHISKER_OFFSETS = [[0, 0], [0.25, 0.14], [-0.25, 0.14], [0.25, -0.10], [-0.25, -0.10]];
function computeSafeThirdPersonCamera(dt) {
  const px = player.position.x, pz = player.position.z;

  // 收集相机弹簧臂半径范围内的建筑墙面与屋面候选网格
  const pad = FIXED_CAM_DIST + 1.4;
  const occCands = [];
  if (camOccBounds &&
      px >= camOccBounds.min.x - pad && px <= camOccBounds.max.x + pad &&
      pz >= camOccBounds.min.z - pad && pz <= camOccBounds.max.z + pad) {
    for (let i = 0; i < cameraOccluderMeshes.length; i++) {
      const e = cameraOccluderMeshes[i];
      if (px + pad >= e.box.min.x && px - pad <= e.box.max.x &&
          pz + pad >= e.box.min.z && pz - pad <= e.box.max.z &&
          e.box.max.y >= playerY + 0.95 && e.box.min.y <= playerY + 14.0) {
        occCands.push(e.mesh);
      }
    }
  }

  for (const b of exteriorShopBounds) {
    if (px + pad >= b.minX && px - pad <= b.maxX && pz + pad >= b.minZ && pz - pad <= b.maxZ) {
      occCands.push(previews.get(b.building));
    }
  }

  // ① 检测角色头顶是否处于屋檐/室内天花板下方：进屋后自动压低俯角并收拢跟随臂，镜头直接钻过门楣跟进屋内！
  let ceilingY = Infinity;
  if (occCands.length) {
    camRay.set(_camOrig.set(px, playerY + 1.45, pz), _upDir);
    camRay.far = 10.5;
    const upHits = camRay.intersectObjects(occCands, false);
    for (let i = 0; i < upHits.length; i++) {
      if (upHits[i].point.y > playerY + 2.35 && upHits[i].point.y < ceilingY) {
        ceilingY = upHits[i].point.y;
      }
    }
  }
  const clearHeight = Math.min(PLAYER_HEIGHT, ceilingY - playerY - 0.34);
  playerHeight = Math.min(clearHeight, playerHeight + (clearHeight - playerHeight) * (1 - Math.exp(-8 * dt)));
  const avatar = player.userData.avatar;
  if (avatar) avatar.scale.setScalar(playerHeight / PLAYER_HEIGHT);
  playerShadow.scale.setScalar(playerHeight / ORIGINAL_PLAYER_HEIGHT);
  const heightGain = playerHeight - ORIGINAL_PLAYER_HEIGHT;
  const anchorY = playerY + 1.72 + heightGain * 0.55;
  const isIndoors = ceilingY < playerY + 10.0;
  const effPitchGoal = isIndoors ? clamp(pitchTarget, -0.18, 0.24) : pitchTarget;
  pitch += (effPitchGoal - pitch) * Math.min(1, dt * 10);
  yaw += (yawTarget - yaw) * Math.min(1, dt * 12);

  let maxArm = isIndoors ? 4.65 : FIXED_CAM_DIST;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  // 向上仰视（pitch < 0）时相机稳贴地面之上，同时大幅抬升注视点，一览宏伟上元灯楼与漫天花灯全景
  const armPitch = Math.max(-0.18, pitch);
  let armX = -fx * Math.cos(armPitch);
  let armY = Math.sin(armPitch);
  let armZ = -fz * Math.cos(armPitch);
  if (isIndoors && anchorY + armY * maxArm > ceilingY - 0.45) {
    const maxSin = clamp((ceilingY - 0.45 - anchorY) / maxArm, 0.04, 0.55);
    const cosA = Math.sqrt(Math.max(0.1, 1 - maxSin * maxSin));
    armX = -fx * cosA;
    armY = maxSin;
    armZ = -fz * cosA;
  }

  // ② 5 束双向视锥触须射线（同时检测内外法线墙面，彻底杜绝薄墙背面漏检与镜头边缘擦墙）
  let safeDist = maxArm;
  if (occCands.length) {
    _camDir.set(armX, armY, armZ).normalize();
    _camRight.set(fz, 0, -fx).normalize();
    _camUp.crossVectors(_camDir, _camRight).normalize();

    for (let wi = 0; wi < WHISKER_OFFSETS.length; wi++) {
      const ox = _camRight.x * WHISKER_OFFSETS[wi][0] + _camUp.x * WHISKER_OFFSETS[wi][1];
      const oy = _camRight.y * WHISKER_OFFSETS[wi][0] + _camUp.y * WHISKER_OFFSETS[wi][1];
      const oz = _camRight.z * WHISKER_OFFSETS[wi][0] + _camUp.z * WHISKER_OFFSETS[wi][1];
      const sx = px + ox, sy = anchorY + oy, sz = pz + oz;

      camRay.set(_camOrig.set(sx, sy, sz), _camDir);
      camRay.far = maxArm + 0.35;
      const fwdHits = camRay.intersectObjects(occCands, false);
      for (let i = 0; i < fwdHits.length; i++) {
        const d = fwdHits[i].distance;
        if (d > 0.28) { safeDist = Math.min(safeDist, d - 0.36); break; }
      }

      const ex = sx + _camDir.x * safeDist, ey = sy + _camDir.y * safeDist, ez = sz + _camDir.z * safeDist;
      _wallDir.set(-_camDir.x, -_camDir.y, -_camDir.z);
      camRay.set(_camOrig.set(ex, ey, ez), _wallDir);
      camRay.far = Math.max(0.05, safeDist - 0.25);
      const revHits = camRay.intersectObjects(occCands, false);
      if (revHits.length) {
        const lastH = revHits[revHits.length - 1];
        const distFromPlayer = safeDist - lastH.distance;
        if (distFromPlayer > 0.25) safeDist = Math.min(safeDist, distFromPlayer - 0.34);
      }
    }
  }
  safeDist = clamp(safeDist, MIN_CAM_DIST, maxArm);
  const dampRate = safeDist < activeCamDist ? 28 : 6.8;
  activeCamDist += (safeDist - activeCamDist) * (1 - Math.exp(-dt * dampRate));

  const camY = Math.max(playerY + 0.58, anchorY + armY * activeCamDist + camBob * 0.6);
  const desired = new T.Vector3(
    px + armX * activeCamDist,
    isIndoors ? Math.min(camY, ceilingY - 0.38) : camY,
    pz + armZ * activeCamDist
  );
  const skyTiltLift = Math.max(0, -pitch) * 11.5;
  const lookGoal = new T.Vector3(
    px + fx * (Math.max(0, -pitch) * 3.2),
    playerY + 1.56 + heightGain * 0.56 + skyTiltLift + camBob * 0.25,
    pz + fz * (Math.max(0, -pitch) * 3.2)
  );
  return { desired, lookGoal, occCands };
}

// ③ 视线残余遮挡半透明保底：万一在极窄墙角仍有梁枋横在镜头与主角之间，临时柔化透明，移开即刻恢复
function updateCameraLineOfSightFade(occCands, dt) {
  const px = player.position.x, py = playerY + playerHeight * 0.54, pz = player.position.z;
  const dx = px - camera.position.x, dy = py - camera.position.y, dz = pz - camera.position.z;
  const dist = Math.hypot(dx, dy, dz);
  const hitSet = new Set();
  if (dist > 0.35 && occCands && occCands.length) {
    _camDir.set(dx / dist, dy / dist, dz / dist);
    camRay.set(camera.position, _camDir);
    camRay.far = dist - 0.28;
    const hits = camRay.intersectObjects(occCands, false);
    for (let i = 0; i < hits.length; i++) {
      const m = hits[i].object;
      if (m && m.isMesh && m.material && !Array.isArray(m.material)) hitSet.add(m);
    }
  }
  hitSet.forEach(mesh => {
    if (!fadedCameraMeshes.has(mesh)) {
      const orig = mesh.material;
      const cloneMat = orig.clone();
      cloneMat.transparent = true;
      mesh.material = cloneMat;
      fadedCameraMeshes.set(mesh, { original: orig, hold: 0 });
    }
  });
  fadedCameraMeshes.forEach((state, mesh) => {
    state.hold = hitSet.has(mesh) ? .15 : Math.max(0, state.hold - dt);
    const target = state.original.opacity * (state.hold > 0 ? .2 : 1);
    mesh.material.opacity += (target - mesh.material.opacity) * (1 - Math.exp(-12 * dt));
    if (!state.hold && Math.abs(mesh.material.opacity - target) < .01) {
      mesh.material.dispose();
      mesh.material = state.original;
      fadedCameraMeshes.delete(mesh);
    }
  });
}

function updateStreet(dt, t) {
  const startX = player.position.x, startZ = player.position.z;
  const motion = stairWalk ? gaits.walk : gaits[gait];
  const turnDir = (turnL ? 1 : 0) - (turnR ? 1 : 0);
  if (turnDir) yawTarget += turnDir * dt * 1.45;
  const moveYaw = yaw;
  const fwdIn = clamp((keys.W ? 1 : 0) - (keys.S ? 1 : 0) + joyY, -1, 1);
  const leftIn = clamp((keys.A ? 1 : 0) - (keys.D ? 1 : 0) - joyX, -1, 1);
  let ix = fwdIn * Math.sin(moveYaw) + leftIn * Math.cos(moveYaw);
  let iz = fwdIn * Math.cos(moveYaw) - leftIn * Math.sin(moveYaw);
  let len = Math.hypot(ix, iz);
  const manual = len > 0;
  if (manual) {
    autoTarget = null;
    if (stairWalk) stopStairWalk();
  }
  if (stairCamHold > 0) stairCamHold = Math.max(0, stairCamHold - dt);
  if (stairWalk) {
    const wp = stairWalk.pts[stairWalk.idx];
    const dx = wp[0] - player.position.x, dz = wp[2] - player.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.34) {
      stairWalk.idx++;
      if (stairWalk.idx >= stairWalk.pts.length) {
        const endYaw = stairWalk.endYaw;
        const endY = wp[1];
        stairWalk = null;
        vel.x = 0; vel.z = 0;
        playerY = sampleGroundY(player.position.x, player.position.z, endY);
        player.position.y = playerY;
        playerShadow.position.set(player.position.x, playerY + .025, player.position.z);
        pitchTarget = 0.24;
        if (endYaw !== undefined && stairCamHold <= 0) {
          let yd = endYaw - yawTarget;
          while (yd > Math.PI) yd -= Math.PI * 2;
          while (yd < -Math.PI) yd += Math.PI * 2;
          yawTarget += yd;
        }
      }
    }
    if (stairWalk) {
      const tw = stairWalk.pts[stairWalk.idx];
      const sdx = tw[0] - player.position.x, sdz = tw[2] - player.position.z;
      const sdist = Math.hypot(sdx, sdz) || 1;
      const spd = sdist < 1.0 ? 3.4 : 4.6;
      vel.x = (sdx / sdist) * spd;
      vel.z = (sdz / sdist) * spd;
      const nx = player.position.x + vel.x * dt;
      const nz = player.position.z + vel.z * dt;
      const prevPt = stairWalk.idx > 0 ? stairWalk.pts[stairWalk.idx - 1] : [player.position.x, playerY, player.position.z];
      const segLen = Math.hypot(tw[0] - prevPt[0], tw[2] - prevPt[2]) || 1;
      const segProg = clamp(1 - Math.hypot(tw[0] - nx, tw[2] - nz) / segLen, 0, 1);
      const expectY = prevPt[1] + (tw[1] - prevPt[1]) * segProg;
      const descending = tw[1] < prevPt[1] - 0.15;
      const probeY = descending ? Math.min(playerY, expectY + 0.45) : Math.max(playerY, expectY - 0.35);
      const rawY = sampleGroundY(nx, nz, probeY);
      const targetY = Math.abs(rawY - expectY) < 1.1 ? rawY : expectY;
      playerY += (targetY - playerY) * Math.min(1, dt * 18);
      if (Math.abs(targetY - playerY) < 0.004) playerY = targetY;
      player.position.set(nx, playerY, nz);
      playerShadow.position.set(nx, playerY + .025, nz);
      if (playerAuraLight) playerAuraLight.position.set(nx, playerY + 2.3, nz);
      if (stairCamHold <= 0) {
        const moveAngle = Math.atan2(vel.x, vel.z);
        let yd = moveAngle - yawTarget;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        yawTarget += yd * Math.min(1, dt * 4.8);
        pitchTarget += (0.22 - pitchTarget) * Math.min(1, dt * 5);
      }
    }
  } else {
    if (!manual && autoTarget) {
      while (autoTarget.length && Math.hypot(autoTarget[0].x - player.position.x, autoTarget[0].z - player.position.z) < .4) {
        autoTarget.shift();
      }
      if (autoTarget.length) {
        const point = autoTarget[0];
        ix = clamp((point.x - player.position.x) / 1.6, -1, 1);
        iz = clamp((point.z - player.position.z) / 1.6, -1, 1);
      } else autoTarget = null;
    }
    len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; }
    const scale = motion.speed * ((autoTarget && !manual) ? .85 : 1);

    const kMove = 1 - Math.exp(-dt * (len > 0 ? ACCEL : DRAG));
    vel.x += (ix * SPEED * scale - vel.x) * kMove;
    vel.z += (iz * SPEED * scale - vel.z) * kMove;
    if (Math.abs(vel.x) < .02) vel.x = 0;
    if (Math.abs(vel.z) < .02) vel.z = 0;
    const oldX = player.position.x, oldZ = player.position.z;
    const wantX = oldX + vel.x * dt, wantZ = oldZ + vel.z * dt;
    let nx = clamp(wantX, -84, 84), nz = clamp(wantZ, -62, 311.5 + STREET_EXT);
    if (nx !== wantX) vel.x = 0;
    if (nz !== wantZ) vel.z = 0;
    const isBlocked = (tx, tz) => isExteriorShopBlocked(tx, tz) || isTowerWallBlocked(tx, tz, playerY) || isSolidWallBlocked(oldX, oldZ, tx, tz, playerY);
    if (isBlocked(nx, nz)) {
      const canX = !isBlocked(nx, oldZ);
      const canZ = !isBlocked(oldX, nz);
      if (canX && !canZ) { nz = oldZ; vel.z = 0; }
      else if (canZ && !canX) { nx = oldX; vel.x = 0; }
      else { nx = oldX; nz = oldZ; vel.x = 0; vel.z = 0; }
    }
    const targetY = sampleGroundY(nx, nz, playerY);
    playerY += (targetY - playerY) * Math.min(1, dt * 18);
    if (Math.abs(targetY - playerY) < 0.004) playerY = targetY;
    player.position.set(nx, playerY, nz);
    playerShadow.position.set(nx, playerY + .025, nz);
    if (playerAuraLight) playerAuraLight.position.set(nx, playerY + 2.3, nz);
  }

  // 静态建筑复用阴影贴图，人物使用脚下的随身阴影。
  if (sunLight && (renderer.shadowMap.needsUpdate || shadowOrigin.distanceToSquared(player.position) > 16)) {
    followSun(TIME_PRESETS[timeMode].sunOffset);
    shadowOrigin.copy(player.position);
    renderer.shadowMap.needsUpdate = true;
  }
  const distance = Math.hypot(player.position.x - startX, player.position.z - startZ);
  const speed = distance / Math.max(.001, dt), swing = Math.min(1, speed / (SPEED * motion.speed));
  stepPhase += distance * motion.cadence / (SPEED * motion.speed);
  if (speed > .3) {
    const targetRot = Math.atan2(vel.x, vel.z);
    let diff = targetRot - player.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    player.rotation.y += diff * Math.min(1, dt * 13);
  }
  const sw = Math.sin(t * 12) * .4 * swing;
  if (player.userData.legs) {
    player.userData.legs[0].rotation.x = sw; player.userData.legs[1].rotation.x = -sw;
  } else if (player.userData.glbModel) {
    const by = player.userData.glbBaseY || 0;
    const m = player.userData.glbModel;
    const beat = Math.sin(stepPhase);
    const blend = 1 - Math.exp(-18 * dt);
    for (const {pivot, kind, side} of player.userData.limbs) {
      const angle = beat * motion.stride * swing * side * (kind === 'arm' ? 1 : -1);
      pivot.rotation.x += (angle - pivot.rotation.x) * blend;
    }
    const lift = motion === gaits.hop ? Math.abs(beat) : beat * beat;
    m.position.y += (by + lift * motion.lift * swing - m.position.y) * blend;
    m.rotation.x += (.035 * motion.speed * swing - m.rotation.x) * blend;
    m.rotation.z += (beat * .022 * swing - m.rotation.z) * blend;
  }
  camBob = Math.sin(t * 7.5) * .014 * swing;

  walkers.forEach(w => {
    if (w.mixer) w.mixer.update(dt);
    w.z += w.dir * w.speed * dt;
    if (w.z >= 160 + STREET_EXT || w.z <= -19) { w.z = Math.max(-19, Math.min(160 + STREET_EXT, w.z)); w.dir *= -1; }
    w.obj.position.z = w.z;
    w.obj.position.y = w.baseY + Math.abs(Math.sin(t * 8 + w.phase)) * .025;
    w.obj.rotation.y = w.dir > 0 ? 0 : Math.PI;
    w.sh.position.set(w.x, .025, w.z);
    const step = Math.sin(t * 8 + w.phase);
    w.limbs.forEach(({ pivot, kind, side }) => {
      pivot.rotation.x = step * side * (kind === 'leg' ? -.32 : .25);
    });
  });

  let best = null, bestD = 6.4;
  hitSpots.forEach(s => {
    const d = Math.hypot(s.pos.x - player.position.x, s.pos.z - player.position.z);
    if (d < bestD) { bestD = d; best = s; }
  });
  if (best !== nearby) {
    nearby = best;
    if (best) { $('shopHintName').textContent = best.name; show(shopHint); }
    else hide(shopHint);
  }
  const wellD = Math.hypot(WELL_X - player.position.x, WELL_Z - player.position.z);
  const nowWellNear = wellD < 3.1 && wellHits.length > 0;
  if (nowWellNear !== wellNear) {
    wellNear = nowWellNear;
    if (wellNear) show($('wellHint')); else hide($('wellHint'));
  }

  // ④ 洛克王国式固定比例防穿模第三人称视角实时解算
  const kCam = 1 - Math.exp(-dt * 15);
  const camState = computeSafeThirdPersonCamera(dt);
  const fpR = TIME_PRESETS[timeMode] || TIME_PRESETS.day;
  if (scene.fog) {
    scene.fog.near += (fpR.fogNear - scene.fog.near) * kCam;
    scene.fog.far += (fpR.fogFar - scene.fog.far) * kCam;
  }
  camera.position.lerp(camState.desired, kCam);
  camLookCur.lerp(camState.lookGoal, Math.min(1, dt * 18));
  camera.lookAt(camLookCur);
  camera.updateMatrixWorld();
  updateCameraLineOfSightFade(camState.occCands, dt);
  if (skyCelestialGroup) skyCelestialGroup.position.set(camera.position.x, 0, camera.position.z);
  updateTags();
  updateGuide(t);
  updateFloorNav();
}
// 茶铺与布庄真实三维自动走楼梯系统（1.5x 等比例放大后精确映射坐标）
let stairWalk = null;
let stairCamHold = 0;
const STAIR_ROUTES = {
  silk_1_2: {
    status: '正在走楼梯 · 上二楼',
    endYaw: Math.PI,
    pts: [
      [20.18, 0.78, 42.84],
      [28.35, 3.68, 42.84],
      [28.35, 3.68, 45.84],
      [20.18, 6.50, 45.84],
      [19.66, 6.50, 40.30]
    ]
  },
  silk_1_3: {
    status: '正在走楼梯 · 一路上三楼',
    endYaw: Math.PI,
    pts: [
      [20.18, 0.78, 42.84],
      [28.35, 3.68, 42.84],
      [28.35, 3.68, 45.84],
      [20.18, 6.50, 45.84],
      [19.96, 6.50, 44.34],
      [20.18, 6.50, 42.84],
      [28.35, 9.23, 42.84],
      [28.35, 9.23, 45.84],
      [20.18, 11.98, 45.84],
      [19.66, 11.98, 40.30]
    ]
  },
  silk_2_3: {
    status: '正在走楼梯 · 上三楼',
    endYaw: Math.PI,
    pts: [
      [20.18, 6.50, 42.84],
      [28.35, 9.23, 42.84],
      [28.35, 9.23, 45.84],
      [20.18, 11.98, 45.84],
      [19.66, 11.98, 40.30]
    ]
  },
  silk_2_1: {
    status: '正在走楼梯 · 下一楼',
    endYaw: Math.PI,
    pts: [
      [20.18, 6.50, 45.84],
      [28.35, 3.68, 45.84],
      [28.35, 3.68, 42.84],
      [20.18, 0.78, 42.84],
      [19.66, 0.78, 40.60]
    ]
  },
  silk_3_2: {
    status: '正在走楼梯 · 下二楼',
    endYaw: Math.PI,
    pts: [
      [20.18, 11.98, 45.84],
      [28.35, 9.23, 45.84],
      [28.35, 9.23, 42.84],
      [20.18, 6.50, 42.84],
      [19.66, 6.50, 40.60]
    ]
  },
  silk_3_1: {
    status: '正在走楼梯 · 一路下一楼',
    endYaw: Math.PI,
    pts: [
      [20.18, 11.98, 45.84],
      [28.35, 9.23, 45.84],
      [28.35, 9.23, 42.84],
      [20.18, 6.50, 42.84],
      [19.96, 6.50, 44.34],
      [20.18, 6.50, 45.84],
      [28.35, 3.68, 45.84],
      [28.35, 3.68, 42.84],
      [20.18, 0.78, 42.84],
      [19.66, 0.78, 40.60]
    ]
  },
  tea_n_1_2: {
    status: '正在走楼梯 · 上二楼',
    endYaw: 0,
    pts: [
      [-12.53, 0.87, 4.53],
      [-19.95, 6.67, 4.53],
      [-21.30, 6.99, 4.53],
      [-21.00, 6.99, 7.50]
    ]
  },
  tea_n_2_1: {
    status: '正在走楼梯 · 下一楼',
    endYaw: Math.PI / 2,
    pts: [
      [-21.30, 6.99, 4.53],
      [-19.95, 6.67, 4.53],
      [-12.53, 0.87, 4.53],
      [-10.95, 0.87, 5.40]
    ]
  }
};
const STAIR_TRIGGERS = [
  {
    id: 'silk_1f', title: '瑞福祥锦缎庄 · 一楼楼梯口',
    match: (x, y, z) => y < 3.3 && x >= 16.5 && x <= 26.5 && z >= 38.0 && z <= 47.8,
    actions: [
      { label: '自动走楼梯 · 上二楼 ▸', route: 'silk_1_2' },
      { label: '一路走上三楼 ▸', route: 'silk_1_3', secondary: true }
    ]
  },
  {
    id: 'silk_2f', title: '瑞福祥锦缎庄 · 二楼楼梯口',
    match: (x, y, z) => y >= 4.8 && y <= 8.5 && x >= 16.5 && x <= 26.5 && z >= 38.5 && z <= 48.0,
    actions: [
      { label: '自动走楼梯 · 上三楼 ▸', route: 'silk_2_3' },
      { label: '自动走楼梯 · 下一楼 ▸', route: 'silk_2_1', secondary: true }
    ]
  },
  {
    id: 'silk_3f', title: '瑞福祥锦缎庄 · 三楼楼梯口',
    match: (x, y, z) => y >= 9.7 && x >= 16.5 && x <= 26.5 && z >= 38.5 && z <= 48.0,
    actions: [
      { label: '自动走楼梯 · 下二楼 ▸', route: 'silk_3_2' },
      { label: '一路走下一楼 ▸', route: 'silk_3_1', secondary: true }
    ]
  },
  {
    id: 'tea_n_1f', title: '京华茶楼 · 一楼楼梯口',
    match: (x, y, z) => y < 3.5 && x >= -17.5 && x <= -8.6 && z >= 1.4 && z <= 8.2,
    actions: [{ label: '自动走楼梯 · 上二楼 ▸', route: 'tea_n_1_2' }]
  },
  {
    id: 'tea_n_2f', title: '京华茶楼 · 二楼楼梯口',
    match: (x, y, z) => y >= 4.8 && x >= -25.4 && x <= -17.8 && z >= 1.9 && z <= 7.9,
    actions: [{ label: '自动走楼梯 · 下一楼 ▸', route: 'tea_n_2_1' }]
  }
];
let floorNavKey = '';
const STAIR_SHOP_LAYOUTS = Object.fromEntries(
  D.shops.filter(shop => shop.id === 'tea' || shop.id === 'silk').map(shop => {
    const lay = SHOP_LAYOUT_SOLVED[shop.id];
    const side = shop.side === 'L' ? -1 : 1;
    return [shop.id, {
      baseX: side * (shop.glbFrontOffset || 11.8),
      baseZ: shop.z,
      px: lay.px,
      pz: lay.pz,
      scaleX: FURNISHING_SCALE * lay.sz,
      scaleY: FURNISHING_SCALE * lay.sy,
      scaleZ: FURNISHING_SCALE * lay.sx
    }];
  })
);
function startStairWalk(routeKey) {
  const r = STAIR_ROUTES[routeKey];
  if (!r || !player || exteriorShopBounds.some(b => b.building === 'shop-' + routeKey.split('_')[0])) return;
  const st = STAIR_SHOP_LAYOUTS[routeKey.split('_')[0]];
  const points = r.pts.map(([ox, oy, oz]) => [
    st.px + (ox - st.baseX) * st.scaleX,
    oy * st.scaleY,
    st.pz + (oz - st.baseZ) * st.scaleZ
  ]);
  autoTarget = null;
  stairCamHold = 0;
  let startIdx = 0;
  // 若玩家已踏上第一二步台阶，跳过入口起跑点直接顺势往前走，绝不倒退
  if (points.length >= 2) {
    const p0 = points[0], p1 = points[1];
    const segX = p1[0] - p0[0], segZ = p1[2] - p0[2];
    const segL = Math.hypot(segX, segZ) || 1;
    const relX = player.position.x - p0[0], relZ = player.position.z - p0[2];
    const along = (relX * segX + relZ * segZ) / segL;
    const perp = Math.abs(relX * segZ - relZ * segX) / segL;
    if (along > 0.25 && along < segL - 0.3 && perp < 1.15) startIdx = 1;
  }
  stairWalk = { key: routeKey, status: r.status, pts: points, idx: startIdx, endYaw: r.endYaw };
  floorNavKey = '';
  updateFloorNav();
}
function stopStairWalk() {
  stairWalk = null;
  vel.x = 0; vel.z = 0;
  floorNavKey = '';
  updateFloorNav();
}
function updateFloorNav() {
  const el = $('floorNav');
  if (!el || !player) return;
  if (stairWalk) {
    const key = 'walk:' + stairWalk.key;
    if (key === floorNavKey) return;
    floorNavKey = key;
    el.innerHTML = '';
    const title = document.createElement('div');
    title.className = 'floor-nav-title';
    title.textContent = stairWalk.status;
    el.appendChild(title);
    const sub = document.createElement('div');
    sub.className = 'floor-nav-sub';
    sub.textContent = '沿真实木阶前行中 · 按 WASD 可随时接管';
    el.appendChild(sub);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'floor-nav-btn stop';
    btn.textContent = '停下脚步';
    btn.addEventListener('click', e => { e.stopPropagation(); stopStairWalk(); });
    el.appendChild(btn);
    el.classList.remove('hidden');
    return;
  }
  const px = player.position.x, pz = player.position.z;
  const trig = STAIR_TRIGGERS.find(t => {
    const st = STAIR_SHOP_LAYOUTS[t.id.split('_')[0]];
    return t.match(
      st.baseX + (px - st.px) / st.scaleX,
      playerY / st.scaleY,
      st.baseZ + (pz - st.pz) / st.scaleZ
    );
  });
  if (!trig) {
    if (floorNavKey !== '') { floorNavKey = ''; el.classList.add('hidden'); }
    return;
  }
  const key = 'trig:' + trig.id;
  if (key === floorNavKey) return;
  floorNavKey = key;
  el.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'floor-nav-title';
  title.textContent = trig.title;
  el.appendChild(title);
  trig.actions.forEach(act => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'floor-nav-btn' + (act.secondary ? ' secondary' : '');
    btn.textContent = act.label;
    btn.addEventListener('click', e => { e.stopPropagation(); startStairWalk(act.route); });
    el.appendChild(btn);
  });
  el.classList.remove('hidden');
}

// 按原材质合批，顶点采用模型摆放后的世界坐标。仅生成远景绘制副本。
// 建筑和行人按队列依次处理，只保留一个计算任务。双击离线版时沿用本地计算。
let meshWorker;
function reduceForDisplay(data) {
  if (location.protocol === 'file:' || !window.Worker || meshWorker === null) return reduceStreetMesh(data);
  if (!meshWorker) meshWorker = new Worker('street-mesh.js?v=20261214-entry');
  return new Promise((resolve, reject) => {
    meshWorker.onmessage = e => resolve(e.data);
    meshWorker.onerror = event => {
      meshWorker.terminate();
      meshWorker = null;
      reject(event);
    };
    meshWorker.postMessage(data, [data.indices.buffer, data.xyz.buffer]);
  });
}
async function batchSurface(parts) {
  let vertices = 0, count = 0;
  for (const { geometry: g } of parts) {
    vertices += g.attributes.position.count;
    count += g.index ? g.index.count : g.attributes.position.count;
  }
  const xyz = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const uv = new Float32Array(vertices * 2);
  const indices = new Uint32Array(count);
  const v = new T.Vector3(), normalMatrix = new T.Matrix3();
  let base = 0, offset = 0;
  for (const mesh of parts) {
    const g = mesh.geometry, attr = g.attributes;
    normalMatrix.getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < attr.position.count; i++) {
      v.fromBufferAttribute(attr.position, i).applyMatrix4(mesh.matrixWorld).toArray(xyz, (base+i)*3);
      v.fromBufferAttribute(attr.normal, i).applyNormalMatrix(normalMatrix).toArray(normals, (base+i)*3);
    }
    if (attr.uv) uv.set(attr.uv.array, base*2);
    const n = g.index ? g.index.count : attr.position.count;
    for (let i = 0; i < n; i++) indices[offset++] = base + (g.index ? g.index.array[i] : i);
    base += attr.position.count;
  }
  const { draw, remap, size, positions, distant } = await reduceForDisplay({ indices, xyz });
  const geometry = new T.BufferGeometry();
  function copy(name, source, stride) {
    const data = new Float32Array(size * stride);
    for (let i = 0; i < remap.length; i++) {
      const dst = remap[i];
      if (dst >= size) continue;
      for (let j = 0; j < stride; j++) data[dst*stride+j] = source[i*stride+j];
    }
    geometry.setAttribute(name, new T.BufferAttribute(data, stride));
  }
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  copy('normal', normals, 3);
  copy('uv', uv, 2);
  geometry.setIndex(new T.BufferAttribute(draw, 1));
  const batch = new T.Mesh(geometry, parts[0].material);
  if (distant?.length) {
    const horizon = new T.BufferGeometry();
    for (const key in geometry.attributes) horizon.setAttribute(key, geometry.attributes[key]);
    horizon.setIndex(new T.BufferAttribute(distant, 1));
    batch.userData.levels = [geometry, horizon];
  }
  batch.receiveShadow = batch.castShadow = true;
  return batch;
}

const streetBatches = [];
const walkerDraws = [];
async function prepareDistantDraws(entry) {
  if (!window.MeshoptSimplifier?.supported) return;
  await MeshoptSimplifier.ready;
  let start = performance.now();
  const { root } = entry;
  const groups = new Map();
  root.updateMatrixWorld(true);
  for (const child of root.children) {
    if (child.name === 'furn-cluster') continue;
    child.traverseVisible(o => {
      if (!o.isMesh) return;
      if (!groups.has(o.material)) groups.set(o.material, []);
      groups.get(o.material).push(o);
    });
  }
  const batch = new T.Group();
  batch.userData.skipTimeTint = true;
  for (const parts of groups.values()) {
    batch.add(await batchSurface(parts));
    if (performance.now() - start > 6) {
      await new Promise(resolve => setTimeout(resolve, 0));
      start = performance.now();
    }
  }
  batch.visible = false;
  scene.add(batch);
  removePreview(root.name);
  entry.batch = batch;
}
async function prepareWalkerDraws() {
  if (!window.MeshoptSimplifier?.supported) return;
  await MeshoptSimplifier.ready;
  for (const { obj: root } of walkers) {
    root.updateMatrixWorld(true);
    const meshes = [];
    root.traverseVisible(mesh => { if (mesh.isMesh && !mesh.isSkinnedMesh) meshes.push(mesh); });
    for (const mesh of meshes) {
      const full = mesh.geometry, pos = full.attributes.position;
      if (!full.index || full.index.count < 30000 || full.groups.length || !(pos.array instanceof Float32Array)) continue;
      const { draw: indices } = await reduceForDisplay({
        indices: full.index.array.slice(), xyz: pos.array.slice(), walkerError: .003 / mesh.matrixWorld.getMaxScaleOnAxis()
      });
      if (!indices.length || indices.length >= full.index.count) continue;
      const far = new T.BufferGeometry();
      for (const key in full.attributes) far.setAttribute(key, full.attributes[key]);
      far.setIndex(new T.BufferAttribute(indices, 1));
      walkerDraws.push({ root, mesh, full, far });
    }
    await new Promise(resolve => setTimeout(resolve, 0));
  }
}

function renderStreet() {
  for (const { root, batch, bounds } of streetBatches) {
    const distance = bounds.distanceToPoint(camera.position);
    batch.visible = distance > 24;
    if (batch.visible) for (const part of batch.children) {
      const levels = part.userData.levels;
      if (levels) part.geometry = levels[distance > 85 ? 1 : 0];
    }
    root.visible = !batch.visible;
  }
  for (const d of walkerDraws) {
    if (d.root.visible && camera.position.distanceToSquared(d.root.position) > 100) d.mesh.geometry = d.far;
  }
  try { renderer.render(scene, camera); }
  finally {
    for (const d of walkerDraws) d.mesh.geometry = d.full;
    for (const { root, batch } of streetBatches) {
      root.visible = true;
      batch.visible = false;
    }
  }
}

// 预览由原场景的世界坐标和材质烘焙而成。原件到达前只用其边界挡住未就绪的室内。
const previews = new Map();
async function loadStreetPreview() {
  const group = await loadGLBNow('', 'street_entry');
  for (const mesh of group.children) {
    const { building, lo, hi } = mesh.userData;
    previews.set(building, mesh);
    exteriorShopBounds.push({ building, minX: lo[0], maxX: hi[0], minZ: lo[2], maxZ: hi[2] });
    mesh.castShadow = mesh.receiveShadow = true;
  }
  scene.add(group);
  for (const cfg of allShops()) {
    if (cfg.group && previews.has('shop-' + cfg.id)) hidePlaceholder(cfg.group);
  }
}
function hidePlaceholder(group) {
  for (const part of group.children) {
    if (!part.userData.shopId && !part.userData.keep) part.visible = false;
  }
}
function removePreview(name) {
  const mesh = previews.get(name);
  if (!mesh) return;
  mesh.parent.remove(mesh);
  mesh.geometry.dispose();
  previews.delete(name);
  if (!previews.size) mesh.material.dispose();
}
let drawQueue = Promise.resolve();
const interiors = [];
function registerStatic(root, placeholder, building = true) {
  root.updateMatrixWorld(true);
  root.traverse(node => { node.matrixAutoUpdate = false; });
  if (placeholder) hidePlaceholder(placeholder);
  if (timeMode !== 'day') applyTimeToObject(root, timeMode);
  if (building) {
    const index = exteriorShopBounds.findIndex(b => b.building === root.name);
    if (index !== -1) exteriorShopBounds.splice(index, 1);
    const batch = previews.get(root.name);
    if (batch) {
      const entry = { root, batch, bounds: new T.Box3().setFromObject(root) };
      streetBatches.push(entry);
      drawQueue = drawQueue.then(() => prepareDistantDraws(entry)).catch(console.error);
    }
    if (Math.abs(root.position.z - camera.position.z) < 55) renderer.shadowMap.needsUpdate = true;
  }
  for (const obj of root.children) {
    if (obj.name === 'furn-cluster') interiors.push({ obj, bounds: new T.Box3().setFromObject(obj) });
  }
}

// 同一模型的灯饰共享几何和材质，直接复用每个部件的世界矩阵。
const lampBatches = [];
function batchLamps(roots, moving) {
  const groups = new Map();
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverseVisible(o => {
      if (!o.isMesh) return;
      const key = o.geometry.id + ':' + o.material.id;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    });
    root.visible = false;
  }
  for (const parts of groups.values()) {
    const first = parts[0];
    const batch = new T.InstancedMesh(first.geometry, first.material, parts.length);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.frustumCulled = false;
    batch.userData.skipTimeTint = true; // 原节点负责昼夜材质更新
    parts.forEach((part, i) => batch.setMatrixAt(i, part.matrixWorld));
    scene.add(batch);
    if (moving) lampBatches.push({ batch, parts });
  }
}
// 固定同时参与计算的近处点光源数量，避免沿街走动时重复编译着色器。
function updateStreetLights() {
  const cp = camera.position;
  streetPointLights.sort((a, b) => a.position.distanceToSquared(cp) - b.position.distanceToSquared(cp));
  streetPointLights.forEach((light, i) => { light.visible = light.intensity > 0 && i < 4; });
}
let _cullTimer = 0;
function updateDistanceCulling(dt) {
  _cullTimer -= dt;
  if (_cullTimer > 0) return;
  _cullTimer = 0.1;
  const cp = camera.position;
  if (timeMode !== 'day') updateStreetLights();
  for (const f of interiors) f.obj.visible = f.bounds.distanceToPoint(cp) < 23;
  for (const w of walkers) {
    w.sh.visible = w.obj.visible = cp.distanceToSquared(w.obj.position) < 26 * 26;
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  if (document.hidden || phase === 'intro' || phase === 'loading' || phase === 'shop' || phase === 'end' || window.__GAME_BOOT__.state.error) return;
  const elapsed = now - lastTime;
  const dt = Math.min(.05, elapsed / 1000 || .016); lastTime = now;
  const t = now / 1000;
  if (!paused) updateStreet(dt, t);
  updateDistanceCulling(dt);
  // 过街明代花灯随微风轻摇 + 黄昏/夜晚烛火微颤光晕
  for (let i = 0; i < swayingLanterns.length; i++) {
    const sw = swayingLanterns[i];
    sw.obj.rotation.z = Math.sin(t * 1.45 + sw.phase) * sw.amp;
    sw.obj.rotation.x = Math.cos(t * 1.12 + sw.phase * 1.3) * sw.amp * 0.55;
    sw.obj.updateMatrixWorld();
  }
  for (const { batch, parts } of lampBatches) {
    for (let i = 0; i < parts.length; i++) batch.setMatrixAt(i, parts[i].matrixWorld);
    batch.instanceMatrix.needsUpdate = true;
  }
  if (timeMode !== 'day' && lanternHaloSprites.length) {
    const baseOp = (TIME_PRESETS[timeMode] || TIME_PRESETS.night).haloOpacity;
    for (let i = 0; i < lanternHaloSprites.length; i++) {
      const h = lanternHaloSprites[i];
      if (!h.sprite.visible) continue;
      const pulse = 1 + Math.sin(t * 3.1 + h.phase) * 0.055 + Math.sin(t * 7.3 + h.phase * 1.7) * 0.025;
      h.sprite.material.opacity = clamp(baseOp * pulse, 0, 1);
      const sc = h.baseScale * (0.97 + pulse * 0.03);
      h.sprite.scale.set(sc, sc, 1);
    }
  }
  // 辘轳：点到井时转动一下，之后缓慢回到静止
  if (wellCrank.length && wellSpin !== wellSpinTarget) {
    wellSpin += (wellSpinTarget - wellSpin) * Math.min(1, dt * 3);
    wellCrank.forEach(o => { o.rotation.x = wellSpin; });
    if (Math.abs(wellSpinTarget - wellSpin) < .01) wellSpin = wellSpinTarget;
  }
  if (renderer && !document.hidden) {
    try { renderStreet(); }
    catch (err) { paused = true;window.__GAME_BOOT__.fail('三维画面未能完成显示，请点击下方重新打开。', err); }
  }
}

/* ================= 2D 店内背景板 ================= */
const interiorImgs = {};
function drawInterior(cfg) {
  const c = interior, ctx = c.getContext('2d');
  if (cfg.bg) {
    const drawImg = img => {
      if (curShop !== cfg) return;
      c.width = img.naturalWidth || 1400;
      c.height = img.naturalHeight || 900;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, c.width, c.height);
    };
    let img = interiorImgs[cfg.bg];
    if (img && img.complete && img.naturalWidth) { drawImg(img); return; }
    if (!img) {
      img = interiorImgs[cfg.bg] = new Image();
      img.src = encodeURI(cfg.bg);
    }
    img.onload = () => drawImg(img);
    img.onerror = () => { if (curShop === cfg) { c.width = 1400; c.height = 900; drawInteriorProcedural(cfg); } };
    c.width = 1400; c.height = 900;
    drawInteriorProcedural(cfg);
    return;
  }
  c.width = 1400; c.height = 900;
  drawInteriorProcedural(cfg);
}
function drawInteriorProcedural(cfg) {
  const c = interior, ctx = c.getContext('2d'), W = c.width, H = c.height, p = cfg.palette;
  ctx.clearRect(0, 0, W, H);
  let g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, shade(p.wall, 12)); g.addColorStop(.65, p.wall); g.addColorStop(1, shade(p.wall, -58));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // 顶梁与木构
  ctx.fillStyle = p.wood; ctx.fillRect(0, 0, W, 58); ctx.fillRect(0, 58, W, 14);
  ctx.fillStyle = shade(p.wood, -30); ctx.fillRect(0, 72, W, 10);
  for (let x = 80; x < W; x += 250) { ctx.fillStyle = shade(p.wood, -25); ctx.fillRect(x, 0, 26, 240); }
  ctx.fillStyle = shade(p.wall, -70); ctx.fillRect(0, 240, W, 12);

  // 木格窗 + 透光
  function windowPane(cx, cy, w, h) {
    ctx.fillStyle = shade(p.glow, 26); ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
    ctx.strokeStyle = p.wood; ctx.lineWidth = 9; ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
    ctx.lineWidth = 5;
    for (let i = 1; i < 4; i++) { const xx = cx - w / 2 + i * w / 4; ctx.beginPath(); ctx.moveTo(xx, cy - h / 2); ctx.lineTo(xx, cy + h / 2); ctx.stroke(); }
    for (let i = 1; i < 3; i++) { const yy = cy - h / 2 + i * h / 3; ctx.beginPath(); ctx.moveTo(cx - w / 2, yy); ctx.lineTo(cx + w / 2, yy); ctx.stroke(); }
  }
  windowPane(700, 250, 420, 300);
  windowPane(190, 260, 250, 270);
  windowPane(1210, 260, 250, 270);

  // 斜射光
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = 'rgba(255,228,160,.13)';
  ctx.beginPath(); ctx.moveTo(500, 100); ctx.lineTo(900, 100); ctx.lineTo(1180, H); ctx.lineTo(760, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(70, 130); ctx.lineTo(310, 130); ctx.lineTo(520, H); ctx.lineTo(230, H); ctx.closePath(); ctx.fill();
  ctx.restore();

  // 木架
  function shelf(x, y, w, h) {
    ctx.fillStyle = shade(p.wood, -18); ctx.fillRect(x, y, w, 16);
    ctx.fillRect(x, y + h - 16, w, 16);
    ctx.fillRect(x, y, 14, h); ctx.fillRect(x + w - 14, y, 14, h);
    for (let i = 1; i < 3; i++) ctx.fillRect(x, y + i * h / 3, w, 12);
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(x + 14, y + 16, w - 28, h - 32);
  }
  shelf(60, 430, 330, 330); shelf(W - 390, 430, 330, 330);

  // 器物
  function vase(cx, cy, s, col) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
    ctx.fillStyle = '#f3f0e6';
    ctx.beginPath(); ctx.moveTo(-10, 60); ctx.bezierCurveTo(-46, 30, -40, -20, -18, -46);
    ctx.lineTo(-20, -62); ctx.lineTo(20, -62); ctx.lineTo(18, -46);
    ctx.bezierCurveTo(40, -20, 46, 30, 10, 60); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-33, 6); ctx.bezierCurveTo(0, 20, 0, -12, 33, 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-24, -30); ctx.lineTo(24, -30); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 20, 7, 0, 7); ctx.fill();
    ctx.restore();
  }
  function teapot(cx, cy, s, col) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, 44, 34, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -30, 16, 6, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(38, -6); ctx.quadraticCurveTo(66, -10, 68, -34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-38, -6); ctx.quadraticCurveTo(-70, -4, -58, 24); ctx.stroke();
    ctx.restore();
  }
  const k = cfg.prop;
  if (k === 'tea') {
    teapot(210, 510, 1.05, '#eee9da'); teapot(300, 520, .72, '#8b5a3c');
    vase(1120, 520, .8, '#4a6a95');
    for (let i = 0; i < 3; i++) { ctx.fillStyle = '#efeade'; ctx.beginPath(); ctx.ellipse(180 + i * 78, 730, 26, 10, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = p.wood; ctx.fillRect(0, 762, W, 16);
  } else if (k === 'silk') {
    ['#a83b41', '#c99a3f', '#3f6f68', '#6a4a7f'].forEach((col, i) => {
      ctx.fillStyle = col; ctx.fillRect(90 + i * 70, 448, 58, 300);
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(96 + i * 70, 448, 10, 300);
      ctx.fillStyle = '#d8c07a'; ctx.fillRect(84 + i * 70, 440, 70, 12);
    });
    ['#d8c07a', '#8c4a4f', '#4f7a74'].forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(1050 + i * 80, 470, 64, 280); });
  } else if (k === 'arms') {
    ctx.strokeStyle = '#565c5e'; ctx.lineWidth = 20; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(100 + i * 70, 730); ctx.lineTo(190 + i * 70, 470); ctx.stroke(); }
    ctx.fillStyle = '#4b5052'; ctx.beginPath(); ctx.ellipse(1160, 620, 130, 42, -.12, 0, 7); ctx.fill();
    ctx.fillStyle = '#6a4a2f'; ctx.fillRect(1060, 655, 190, 60);
    ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 8; ctx.strokeRect(1020, 440, 300, 300);
  } else if (k === 'porcelain') {
    vase(190, 560, 1.15, '#3f6091'); vase(300, 590, .7, '#3f6091');
    vase(1120, 560, 1.05, '#3f6091'); vase(1220, 600, .65, '#8c4a4f');
    ctx.fillStyle = '#f2efe5'; ctx.beginPath(); ctx.ellipse(700, 730, 66, 20, 0, 0, 7); ctx.fill();
  } else if (k === 'foreign') {
    ctx.fillStyle = p.wood; ctx.fillRect(1030, 470, 250, 260);
    ctx.fillStyle = '#d8c07a'; ctx.beginPath(); ctx.arc(1155, 575, 62, 0, 7); ctx.fill();
    ctx.strokeStyle = '#4a3a28'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(1155, 545); ctx.lineTo(1155, 575); ctx.lineTo(1178, 588); ctx.stroke();
    ctx.fillStyle = '#5d8a86'; ctx.beginPath(); ctx.arc(210, 570, 92, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(240,230,190,.65)'; ctx.lineWidth = 3;
    [0.35, .7, 1].forEach(r => { ctx.beginPath(); ctx.ellipse(210, 570, 92 * r, 92, 0, 0, 7); ctx.stroke(); });
    ctx.beginPath(); ctx.ellipse(210, 570, 92, 34, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = p.wood; ctx.fillRect(190, 660, 40, 90);
    ctx.fillStyle = '#e3d3ae'; ctx.fillRect(820, 450, 200, 220);
    ctx.strokeStyle = '#9a7b4a'; ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(830, 480 + i * 40); ctx.bezierCurveTo(880, 460 + i * 40, 960, 500 + i * 40, 1010, 480 + i * 40); ctx.stroke(); }
  } else if (k === 'wine') {
    [130, 240, 340, 1080, 1200].forEach(cx => {
      ctx.fillStyle = '#6f5a4a'; ctx.beginPath(); ctx.ellipse(cx, 660, 46, 62, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#d4c3a4'; ctx.fillRect(cx - 28, 594, 56, 18);
      ctx.fillStyle = '#9e3b32'; ctx.fillRect(cx - 18, 636, 36, 42);
    });
  } else if (k === 'rice') {
    [110, 240, 1060, 1190].forEach((x, i) => {
      ctx.fillStyle = '#8d7a62'; ctx.fillRect(x, 590, 110, 165);
      ctx.fillStyle = i % 2 ? '#e6cf8e' : '#f3efe4';
      ctx.beginPath(); ctx.ellipse(x + 55, 592, 52, 22, 0, Math.PI, Math.PI * 2); ctx.fill();
    });
  } else if (k === 'book') {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#445d7a' : '#5e738c';
        ctx.fillRect(85 + i * 44, 465 + row * 104, 34, 72);
        ctx.fillStyle = '#efe9d8'; ctx.fillRect(92 + i * 44, 475 + row * 104, 10, 32);
        ctx.fillStyle = i % 2 ? '#506780' : '#3d5168';
        ctx.fillRect(1040 + i * 44, 465 + row * 104, 34, 72);
      }
    }
  } else if (k === 'medicine') {
    for (let r = 0; r < 5; r++) for (let col = 0; col < 5; col++) {
      ctx.fillStyle = '#8b7962'; ctx.fillRect(86 + col * 54, 452 + r * 58, 48, 48);
      ctx.fillStyle = '#d8c49a'; ctx.beginPath(); ctx.arc(110 + col * 54, 476 + r * 58, 4, 0, 7); ctx.fill();
      ctx.fillStyle = '#8b7962'; ctx.fillRect(1038 + col * 54, 452 + r * 58, 48, 48);
      ctx.fillStyle = '#d8c49a'; ctx.beginPath(); ctx.arc(1062 + col * 54, 476 + r * 58, 4, 0, 7); ctx.fill();
    }
  } else if (k === 'ink') {
    [130, 210, 290].forEach(x => { ctx.fillStyle = '#2d3035'; ctx.fillRect(x, 510, 42, 130); ctx.strokeStyle = '#c9a252'; ctx.lineWidth = 2; ctx.strokeRect(x + 6, 520, 30, 110); });
    ctx.fillStyle = '#f3eee2'; ctx.fillRect(1050, 450, 250, 270);
    ctx.strokeStyle = '#33363b'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(1100, 500); ctx.quadraticCurveTo(1160, 560, 1230, 510); ctx.moveTo(1110, 590); ctx.lineTo(1240, 620); ctx.stroke();
  } else if (k === 'dye') {
    ['#365578', '#52779c', '#9eb5c8', '#dcd8ce'].forEach((col, i) => {
      ctx.fillStyle = col; ctx.fillRect(92 + i * 68, 452, 54, 295);
    });
    [1085, 1225].forEach(cx => {
      ctx.fillStyle = '#5c5854'; ctx.beginPath(); ctx.ellipse(cx, 675, 58, 66, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2e4e72'; ctx.beginPath(); ctx.ellipse(cx, 620, 48, 16, 0, 0, 7); ctx.fill();
    });
  } else if (k === 'pastry') {
    [140, 260, 1120, 1240].forEach(cx => {
      for (let lv = 0; lv < 3; lv++) {
        ctx.fillStyle = '#c8aa74'; ctx.fillRect(cx - 46, 665 - lv * 44, 92, 38);
        ctx.strokeStyle = '#8b6f42'; ctx.lineWidth = 3; ctx.strokeRect(cx - 46, 665 - lv * 44, 92, 38);
      }
    });
  } else if (k === 'silver' || k === 'bank') {
    ctx.fillStyle = '#3d516c'; ctx.fillRect(95, 550, 250, 180);
    [145, 220, 295].forEach(cx => {
      ctx.fillStyle = k === 'silver' ? '#e0bd66' : '#d8dee4';
      ctx.beginPath(); ctx.ellipse(cx, 640, 26, 16, 0, 0, 7); ctx.fill();
    });
    ctx.fillStyle = '#7c6548'; ctx.fillRect(1040, 520, 260, 160);
    ctx.strokeStyle = '#d4b46c'; ctx.lineWidth = 4;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(1068 + i * 38, 535); ctx.lineTo(1068 + i * 38, 665); ctx.stroke(); }
  } else if (k === 'lantern' || k === 'goods' || k === 'embroidery' || k === 'teastall') {
    const cols = k === 'lantern' ? ['#d45238', '#e6a84c', '#c74848', '#d88c3c'] : ['#9a5a68', '#5e7a6e', '#c9a056', '#56728c'];
    cols.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(125 + i * 65, 560 + (i % 2) * 45, 26, 36, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(1060 + i * 65, 560 + (i % 2) * 45, 26, 36, 0, 0, 7); ctx.fill();
    });
  } else if (k === 'gate') {
    // 南门 · 正阳灯市坊专属内景：朱红城坊门柱、夜空明月与门外鳌山万盏花灯剪影
    const ng = ctx.createLinearGradient(0, 80, 0, 760);
    ng.addColorStop(0, '#18243c'); ng.addColorStop(.55, '#35283a'); ng.addColorStop(1, '#5c3628');
    ctx.fillStyle = ng; ctx.fillRect(390, 96, 620, 666);
    ctx.fillStyle = 'rgba(255,243,206,.88)'; ctx.beginPath(); ctx.arc(860, 195, 42, 0, 7); ctx.fill();
    // 鳌山彩灯塔远影
    for (let row = 0; row < 6; row++) {
      const nL = 3 + row * 2, yL = 320 + row * 62;
      for (let j = 0; j < nL; j++) {
        const xL = 700 + (j - (nL - 1) / 2) * 38;
        ctx.fillStyle = ['#f2a84b', '#e25b3c', '#68b0ab', '#f4d178'][(row + j) % 4];
        ctx.beginPath(); ctx.arc(xL, yL, 15, 0, 7); ctx.fill();
      }
    }
    // 左右朱红大柱与描金斗拱额枋
    ctx.fillStyle = '#881d15'; ctx.fillRect(350, 72, 68, 690); ctx.fillRect(982, 72, 68, 690);
    ctx.fillRect(310, 128, 780, 56);
    ctx.strokeStyle = '#e0ae48'; ctx.lineWidth = 4;
    ctx.strokeRect(354, 220, 60, 18); ctx.strokeRect(986, 220, 60, 18);
  }

  // 柜台
  ctx.fillStyle = shade(p.wood, 8); ctx.fillRect(0, 762, W, 26);
  ctx.fillStyle = shade(p.wood, -28); ctx.fillRect(0, 788, W, H - 788);
  ctx.fillStyle = 'rgba(255,225,160,.10)'; ctx.fillRect(0, 762, W, 6);

  // 人物剪影（左右分居，中央留白）
  function figure(cx, base, s, alpha) {
    ctx.save(); ctx.translate(cx, base); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(30,22,16,' + alpha + ')';
    ctx.beginPath(); ctx.moveTo(-52, 0); ctx.lineTo(-40, -150); ctx.quadraticCurveTo(-62, -205, -30, -225);
    ctx.lineTo(30, -225); ctx.quadraticCurveTo(62, -205, 40, -150); ctx.lineTo(52, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -262, 36, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(20,15,10,' + (alpha + .12) + ')';
    ctx.beginPath(); ctx.ellipse(0, -290, 38, 15, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  figure(148, 782, .92, .56);
  figure(W - 138, 782, .85, .44);

  // 挂轴印
  ctx.fillStyle = 'rgba(158,59,50,.82)'; ctx.fillRect(640, 120, 78, 78);
  ctx.fillStyle = '#f7ecd8'; ctx.font = 'bold 54px "Songti SC","SimSun",serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(cfg.sign, 679, 161);

  // 暗角
  const rg = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, W * .78);
  rg.addColorStop(0, 'rgba(20,14,9,0)'); rg.addColorStop(1, 'rgba(20,14,9,.42)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, H * .55, 0, H);
  bg.addColorStop(0, 'rgba(20,14,9,0)'); bg.addColorStop(1, 'rgba(20,14,9,.58)');
  ctx.fillStyle = bg; ctx.fillRect(0, H * .55, W, H * .45);
}

/* ================= 幕布（开场 / 章节剧情 / 尾声） ================= */
function renderCurtain(item) {
  if (!item) return;
  const nextImage = seq[seqIdx + 1]?.bg;
  if (nextImage && item.k !== 'title') new Image().src = encodeURI(nextImage);
  // 抉择分支占位：按第三章的选择插入不同段落
  if (item.k === 'branch' || item.k === 'branch2' || item.k === 'branch3') {
    let ins = [];
    if (item.k === 'branch') ins = storyChoice === 'A' ? D.branchA : D.branchB;
    else if (item.k === 'branch2') ins = storyChoice === 'A' ? D.branch2A : D.branch2B;
    else ins = storyChoice === 'B' ? D.branch3B : [];
    seq.splice.apply(seq, [seqIdx, 1].concat(ins));
    renderCurtain(seq[seqIdx]); return;
  }
  if (item.k === 'card') { showCard(item); cardMask.dataset.from = 'curtain'; return; }
  // 步骤可带 bg 字段：显示背景剧照（叠加深色遮罩保证文字可读），无 bg 则回落到幕布底色
  if (item.bg) {
    const shadeOverlay = item.k === 'title'
      ? 'radial-gradient(ellipse at 50% 50%,rgba(20,15,11,.34) 0%,rgba(20,15,11,.12) 55%,rgba(20,15,11,.38) 100%)'
      : 'linear-gradient(rgba(23,19,16,.42),rgba(23,19,16,.78))';
    curtain.style.background = '';
    curtain.style.backgroundColor = '#171310';
    curtain.style.backgroundImage = shadeOverlay + ',url("' + encodeURI(item.bg) + '")';
    curtain.style.backgroundPosition = 'center, center';
    curtain.style.backgroundSize = 'cover, cover';
    curtain.style.backgroundRepeat = 'no-repeat, no-repeat';
  } else {
    curtain.style.background = introMode === 'soft' ? 'rgba(18,13,9,.66)' : '#171310';
  }
  let html = '';
  if (item.k === 'title') html = '<h1 class="c-title">' + item.main + '</h1><div class="c-sub">' + (item.sub || '') + '</div>';
  else if (item.k === 'caption') html = '<div class="c-caption">' + item.text + '</div>';
  else if (item.k === 'os') html = '<div class="c-caption" style="font-size:clamp(18px,2.4vw,27px);letter-spacing:.12em">' + item.text + '</div>';
  else if (item.k === 'say') html = '<div class="c-say"><b>' + item.who + '</b>' + (item.note ? '<i>' + item.note + '</i>' : '') + '<p>' + item.text + '</p></div>';
  else if (item.k === 'hold') html = '<p class="c-line">' + item.text + '</p><div class="hold-bar"><i id="holdFill"></i></div><div class="c-hint">按住屏幕不放，攥紧掌心的玉扣</div>';
  else if (item.k === 'riddle') html = '<div class="c-riddle">' + item.q + '</div><div class="c-hint">点击揭谜</div>';
  else if (item.k === 'choose') html = '<p class="c-line">' + item.prompt + '</p><div class="c-choices">' + item.options.map(o => '<button class="c-choice" data-key="' + o.key + '">' + o.label + '</button>').join('') + '</div>';
  else if (item.k === 'prophecyEcho') html = '<div class="c-prophecy">' + (prophecyText || D.defaultProphecy) + '</div>';
  else html = (item.lines || [item.text]).map(s => '<p class="c-line">' + s + '</p>').join('');
  curtainInner.innerHTML = html;
  curtainInner.style.animation = 'none'; void curtainInner.offsetWidth; curtainInner.style.animation = '';
  curtainNext.textContent = item.k === 'riddle' ? '点击揭谜' : (item.k === 'choose' ? '请选择其一' : (item.k === 'hold' ? '' : '点击继续 ▸'));
  const skipBtn = $('btnSkipToCh2');
  if (skipBtn) skipBtn.classList.toggle('hidden', !((phase === 'intro' || phase === 'streetIntro') && item.k !== 'title'));
  if (item.k === 'choose') {
    curtainInner.querySelectorAll('.c-choice').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation(); storyChoice = b.dataset.key; advanceCurtain(true);
    }));
  }
  if (item.k === 'hold') bindHold(item);
}
function bindHold(item) {
  const fill = $('holdFill');
  let start = 0;
  const cleanup = () => {
    cancelAnimationFrame(holdRAF);
    curtain.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointerup', onUp);
  };
  const tick = () => {
    const p = Math.min(1, (performance.now() - start) / 1500);
    if (fill) fill.style.width = (p * 100) + '%';
    if (p >= 1) { item._done = true; cleanup(); curtainNext.textContent = '点击继续 ▸'; return; }
    holdRAF = requestAnimationFrame(tick);
  };
  const onDown = e => { if (e.target.closest('#btnSkipToCh2')) return; e.stopPropagation(); if (item._done || start) return; start = performance.now(); tick(); };
  const onUp = () => { if (item._done) return; cancelAnimationFrame(holdRAF); start = 0; if (fill) fill.style.width = '0%'; };
  curtain.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
}
function beginCurtain(list, mode, next) {
  seq = list; seqIdx = 0; introMode = mode;
  seq.forEach(i => { i._open = false; i._done = false; });
  hide(cardMask); cardMask.dataset.from = '';
  curtain.style.background = mode === 'soft' ? 'rgba(18,13,9,.66)' : '#171310';
  show(curtain); renderCurtain(seq[0]);
  curtain.dataset.next = next;
}
async function jumpToChapter2(withStory = false) {
  if (phase !== 'intro' && phase !== 'streetIntro') return;
  cancelAnimationFrame(holdRAF);
  phase = 'loading';
  hide($('btnSkipToCh2'));
  hide(cardMask);
  show(curtain);
  curtain.style.background = '#171310';
  curtainInner.innerHTML = '<h1 class="c-title">京师烟火</h1><div class="c-sub">第二章 · 万历三十三年</div>';
  curtainNext.textContent = streetStatus;
  if (!(await prepareStreet())) return;
  if (withStory) { startStreetIntro(); return; }
  cardMask.dataset.from = '';
  hide(curtain);
  clearKeys();
  phase = 'street';
  paused = false;
  show(hud);
}
function advanceCurtain(force) {
  if (phase === 'loading') return;
  if (!scene) setTimeout(prepareStreet, 0);
  const cur = seq[seqIdx];
  if (cur) {
    if (cur.k === 'hold' && !cur._done) return;
    if (cur.k === 'choose' && !force) return;
    if (cur.k === 'card' && !force) return;
    if (cur.k === 'riddle' && !cur._open) {
      cur._open = true;
      curtainInner.innerHTML = '<div class="c-riddle">' + cur.q + '</div><div class="c-riddle-a">' + cur.a + '</div>' + (cur.react ? '<p class="c-line c-react">' + cur.react + '</p>' : '');
      curtainInner.style.animation = 'none'; void curtainInner.offsetWidth; curtainInner.style.animation = '';
      curtainNext.textContent = '点击继续 ▸';
      return;
    }
  }
  seqIdx++;
  if (cur && cur.k === 'card') { hide(cardMask); cardMask.dataset.from = ''; }
  if (seqIdx < seq.length) { renderCurtain(seq[seqIdx]); return; }
  const next = curtain.dataset.next;
  hide(curtain);
  if (next === 'montage') beginCurtain(D.montage, 'dark', 'street');
  else if (next === 'street') jumpToChapter2(true);
  else if (next === 'walk') { clearKeys(); phase = 'street'; paused = false; show(hud); }
  else if (next === 'ch3') beginCurtain(D.ch3, 'dark', 'ch4');
  else if (next === 'ch4') beginCurtain(D.ch4, 'dark', 'finale');
  else if (next === 'finale') beginCurtain(D.finale, 'dark', 'epilogue');
  else if (next === 'epilogue') beginCurtain(D.epilogue, 'dark', 'end');
  else if (next === 'end') showEndCard();
}

/* ================= 店内流程 ================= */
const PORTRAITS = {
  '你': { src: 'assets/images/第二章/protagonist2.png', side: 'left', role: 'hero' },
  '关大爷': { src: 'assets/images/第二章/guan_daye.png', side: 'left', role: 'npc' },
  '顾姑姑': { src: 'assets/images/第二章/gu_gugu.png', side: 'left', role: 'npc' },
  '赵铁山': { src: 'assets/images/第二章/zhao_tieshan.png', side: 'left', role: 'npc' },
  '林守拙': { src: 'assets/images/第二章/lin_shouzhuo.png', side: 'left', role: 'npc' },
  '沈怀远': { src: 'assets/images/第二章/shen_huaiyuan.png', side: 'left', role: 'npc' },
  '胡掌柜': { src: 'assets/images/第二章/hu_zhanggui.png', side: 'left', role: 'npc' },
  '陈米商': { src: 'assets/images/第二章/chen_mishang.png', side: 'left', role: 'npc' },
  '周书贾': { src: 'assets/images/第二章/zhou_shujia.png', side: 'left', role: 'npc' },
  '陆大夫': { src: 'assets/images/第二章/lu_daifu.png', side: 'left', role: 'npc' },
  '程墨师': { src: 'assets/images/第二章/cheng_moshi.png', side: 'left', role: 'npc' },
  '蓝师傅': { src: 'assets/images/第二章/lan_shifu3.png', side: 'left', role: 'npc' },
  '福掌柜': { src: 'assets/images/第二章/fu_zhanggui.png', side: 'left', role: 'npc' },
  '金师傅': { src: 'assets/images/第二章/jin_shifu.png', side: 'left', role: 'npc' },
  '钱掌柜': { src: 'assets/images/第二章/qian_zhanggui.png', side: 'left', role: 'npc' },
  '苏绣娘': { src: 'assets/images/第二章/su_xiuniang.png', side: 'left', role: 'npc' },
  '秦老总旗': { src: 'assets/images/第二章/qin_zongqi.png', side: 'left', role: 'npc' },
  '冯灯匠': { src: 'assets/images/第二章/feng_dengjiang.png', side: 'left', role: 'npc' },
  '许茶博士': { src: 'assets/images/第二章/xu_chabo.png', side: 'left', role: 'npc' },
  '孙货郎': { src: 'assets/images/第二章/sun_huolang.png', side: 'left', role: 'npc' }
};
function setPortrait(step) {
  const p = (step && step.k === 'say') ? PORTRAITS[step.who] : null;
  dlgWrap.classList.remove('has-left', 'has-right', 'role-hero', 'role-narr');
  if (!step || step.k !== 'say') dlgWrap.classList.add('role-narr');
  else if (step.who === '你') dlgWrap.classList.add('role-hero');

  if (!p) {
    if (charLeft) charLeft.classList.remove('show');
    if (charRight) charRight.classList.remove('show');
    return;
  }
  const active = p.side === 'left' ? charLeft : charRight;
  const other = p.side === 'left' ? charRight : charLeft;
  if (other) other.classList.remove('show');
  if (active) {
    if (active.dataset.src !== p.src) {
      active.classList.remove('show');
      active.dataset.src = p.src;
      active.src = encodeURI(p.src);
      active.alt = step.who || '';
      void active.offsetWidth;
    }
    active.classList.add('show');
  }
  dlgWrap.classList.add(p.side === 'left' ? 'has-left' : 'has-right');
}
function setDialogue(step) {
  const who = step.k === 'say' ? (step.who || '') : (step.k === 'os' ? '内心独白' : '旁白');
  dlgWho.textContent = who;
  dlgNote.textContent = step.note || '';
  dlgText.textContent = step.text || (step.lines ? step.lines.join('　') : '');
  dlgText.style.textAlign = step.k === 'os' ? 'center' : 'left';
  dlgText.style.fontStyle = step.k === 'os' ? 'italic' : 'normal';
  setPortrait(step);
  dlgText.style.animation = 'none'; void dlgText.offsetWidth; dlgText.style.animation = 'fadeIn .22s ease both';
  show(dlgWrap); hide(choiceWrap); hide(miniWrap);
  shopLayer.classList.add('can-tap');
  $('btnSkip').style.visibility = 'inline';
}
function showChoice(step) {
  setPortrait(null);
  shopLayer.classList.remove('can-tap');
  hide(dlgWrap); hide(miniWrap);
  choiceTitle.textContent = curShop.choiceTitle || '你想先了解哪个';
  choiceList.innerHTML = '';
  curShop.choices.forEach((ch, i) => {
    const b = document.createElement('button');
    b.className = 'choice-btn'; b.textContent = ch.label;
    b.onclick = () => {
      hide(choiceWrap);
      queue.unshift.apply(queue, ch.steps);
      nextStep();
    };
    choiceList.appendChild(b);
  });
  show(choiceWrap);
}
function showLeaveChoice() {
  setPortrait(null);
  shopLayer.classList.remove('can-tap');
  hide(dlgWrap); hide(miniWrap);
  choiceTitle.textContent = '这一铺，看完了';
  choiceList.innerHTML = '';
  const b = document.createElement('button');
  b.className = 'choice-btn'; b.textContent = '回到长街 ▸';
  b.onclick = finishShop;
  choiceList.appendChild(b);
  show(choiceWrap);
}
function showCard(step) {
  $('cardTitle').textContent = step.title || '史料佐证';
  $('cardBody').textContent = step.body || '';
  $('cardSource').textContent = step.source ? '来源：' + step.source : '';
  $('cardNote').textContent = step.note || '';
  $('cardNote').style.display = step.note ? 'block' : 'none';
  show(cardMask);
}
/* 第一期：水井挂点。看一眼，弹史料卡，不进店。 */
let wellNear = false;
function openWell() {
  if (phase !== 'street' || !D.well) return;
  clearKeys(); autoTarget = null;
  wellSpinTarget += Math.PI * 2;   // 摇一圈辘轳
  paused = true;
  showCard(D.well);
  cardMask.dataset.from = 'well';
}
function closeCard() {
  hide(cardMask);
  const from = cardMask.dataset.from;
  cardMask.dataset.from = '';
  if (from === 'well') { paused = false; return; }
  if (from === 'curtain') { advanceCurtain(true); return; }
  nextStep();
}
function nextStep() {
  if (!queue.length) { showLeaveChoice(); return; }
  const step = queue.shift();
  if (step.k === 'say' || step.k === 'narr' || step.k === 'os') setDialogue(step);
  else if (step.k === 'choice') showChoice(step);
  else if (step.k === 'card') showCard(step);
  else if (step.k === 'mini') showBrew();
  else if (step.k === 'seal') grantSeal(step);
  else if (step.k === 'topics') showTopics(step);
  else if (step.k === 'prophecy') showProphecy();
  else if (step.k === 'leave') showLeaveChoice();
  else nextStep();
}
function skipDialogue() {
  while (queue.length && ['say', 'narr', 'os'].indexOf(queue[0].k) >= 0) queue.shift();
  nextStep();
}
function enterShop(id) {
  const cfg = allShops().find(s => s.id === id);
  if (!cfg || phase !== 'street') return;
  clearKeys(); autoTarget = null;
  phase = 'shop'; paused = true; curShop = cfg;
  shopLayer.dataset.shop = cfg.id;
  hide(shopHint); hide(hud);
  show(shopLayer);
  $('shopSign').textContent = cfg.sign;
  $('shopName').textContent = cfg.name;
  $('shopSubtitle').textContent = cfg.subtitle;
  drawInterior(cfg);
  queue = cfg.steps.slice();
  if (cfg.choices && cfg.choices.length && !cfg.steps.some(s => s.k === 'choice')) queue.push({ k: 'choice' });
  if (cfg.topics && cfg.topics.length) {
    const topicTitle = cfg.core ? ('向' + cfg.keeper + '请教 · 三个命题') : ('向' + cfg.keeper + '深聊 · 古今北京掌故与史料');
    queue.push({ k: 'topics', title: topicTitle });
  }
  (cfg.egg || []).forEach(s => queue.push(s));
  (cfg.ending || []).forEach(s => queue.push(s));
  queue.push({ k: 'leave' });
  nextStep();
}
function finishShop() {
  if (!curShop) return;
  const doneId = curShop.id;
  const isCore = !!curShop.core;
  explored.add(doneId);
  if (isCore) visited.add(doneId);
  refreshTagState(doneId);
  curShop = null; queue = [];
  setPortrait(null);
  shopLayer.classList.remove('can-tap');
  delete shopLayer.dataset.shop;
  hide(shopLayer); hide(dlgWrap); hide(choiceWrap); hide(miniWrap); hide(cardMask);
  stopHeat();
  $('visitCount').textContent = visited.size;
  if ($('exploreCount')) $('exploreCount').textContent = explored.size;
  if (visited.size >= D.shops.length) show($('btnEpilogue'));
  clearKeys();
  phase = 'street'; paused = false; show(hud);
}

/* ================= 三命题 · 可全部问完 ================= */
function showTopics(step) {
  setPortrait(null);
  shopLayer.classList.remove('can-tap');
  hide(dlgWrap); hide(miniWrap);
  if (!curShop._asked) curShop._asked = new Set();
  choiceTitle.textContent = step.title || '还想问点什么';
  choiceList.innerHTML = '';
  curShop.topics.forEach((tp, i) => {
    const done = curShop._asked.has(i);
    const b = document.createElement('button');
    b.className = 'choice-btn' + (done ? ' asked' : '');
    b.textContent = tp.label;
    b.onclick = () => {
      curShop._asked.add(i);
      hide(choiceWrap);
      queue.unshift({ k: 'topics', title: step.title });
      queue.unshift.apply(queue, tp.steps);
      nextStep();
    };
    choiceList.appendChild(b);
  });
  const go = document.createElement('button');
  go.className = 'choice-btn go-btn';
  go.textContent = curShop._asked.size >= curShop.topics.length ? '都聊过了，继续 ▸' : '先聊到这儿，继续 ▸';
  go.onclick = () => { hide(choiceWrap); nextStep(); };
  choiceList.appendChild(go);
  show(choiceWrap);
}

/* ================= 五印玉扣 ================= */
const SEAL_ORDER = ['tea', 'silk', 'arms', 'porcelain', 'foreign'];
const SEAL_SHORT = { tea: '茶', silk: '锦', arms: '工', porcelain: '瓷', foreign: '海' };
function grantSeal(step) {
  const first = !seals[step.id];
  seals[step.id] = step;
  updateJade();
  if (!first) { nextStep(); return; }
  showCard({
    title: step.name,
    body: step.desc + '\n\n「' + step.quote + '」\n—— ' + step.who,
    source: '信物 · 裂玉平安扣',
    note: '点击右上角玉扣，可随时回看已集齐的印记与这句话。'
  });
  cardMask.dataset.from = 'seal';
}
function updateJade() {
  const n = SEAL_ORDER.filter(id => seals[id]).length;
  $('jadeCount').textContent = n + ' / 5';
  $('jadeTitle').textContent = n >= 5 ? '五印玉扣' : '裂玉平安扣';
  drawJade($('jadeBig')); drawJade($('jadeSmall'));
  const list = $('jadeSeals'); list.innerHTML = '';
  SEAL_ORDER.forEach(id => {
    const s = seals[id];
    const d = document.createElement('button');
    d.className = 'jade-seal' + (s ? ' on' : '');
    d.innerHTML = '<b>' + SEAL_SHORT[id] + '</b><span>' + (s ? s.name.replace(/^第.印 · /, '') : '尚未结缘') + '</span>';
    if (s) d.onclick = () => { $('jadeQuote').textContent = '「' + s.quote + '」—— ' + s.who; };
    list.appendChild(d);
  });
}
function drawJade(cv) {
  if (!cv) return;
  const c = cv.getContext('2d'), W = cv.width, H = cv.height;
  const cx = W / 2, cy = H * .56, R = W * .3, r = R * .42;
  c.clearRect(0, 0, W, H);
  const g = c.createRadialGradient(cx - R * .3, cy - R * .4, R * .1, cx, cy, R);
  g.addColorStop(0, seals.tea ? '#f2e6c8' : '#eef2e6');
  g.addColorStop(.6, seals.tea ? '#ddd3ac' : '#d5dfcd');
  g.addColorStop(1, seals.tea ? '#b8ac82' : '#a9b7a4');
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill();
  if (seals.tea) { c.fillStyle = 'rgba(196,146,64,.22)'; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill(); }
  c.save(); c.globalCompositeOperation = 'destination-out';
  c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill(); c.restore();
  if (seals.porcelain) {
    c.fillStyle = '#eef2f2'; c.beginPath(); c.arc(cx, cy, r * .96, 0, 7); c.fill();
    c.strokeStyle = '#3f6291'; c.lineWidth = Math.max(1, R * .02);
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(cx, cy, r * (.3 + i * .22), .4 + i, 3.4 + i); c.stroke(); }
    c.fillStyle = '#3f6291'; c.beginPath(); c.arc(cx, cy, r * .16, 0, 7); c.fill();
  }
  // 那道贯穿的旧裂
  c.strokeStyle = 'rgba(90,92,78,.75)'; c.lineWidth = Math.max(1, R * .018);
  c.beginPath();
  c.moveTo(cx - R * .86, cy - R * .42); c.lineTo(cx - R * .3, cy - R * .1);
  c.lineTo(cx - R * .05, cy - R * .34); c.lineTo(cx + R * .35, cy - R * .02);
  c.lineTo(cx + R * .5, cy + R * .3); c.lineTo(cx + R * .88, cy + R * .5);
  c.stroke();
  if (seals.arms) {
    c.save(); c.translate(cx + R * .35, cy - R * .02); c.rotate(.5);
    const s = R * .13;
    c.fillStyle = '#c9d2d6'; c.strokeStyle = '#7e8b91'; c.lineWidth = Math.max(1, R * .012);
    c.beginPath();
    c.moveTo(-s, -s * .5); c.lineTo(-s * .35, -s * .22); c.lineTo(s * .35, -s * .22); c.lineTo(s, -s * .5);
    c.lineTo(s, s * .5); c.lineTo(s * .35, s * .22); c.lineTo(-s * .35, s * .22); c.lineTo(-s, s * .5);
    c.closePath(); c.fill(); c.stroke(); c.restore();
  }
  if (seals.foreign) {
    c.strokeStyle = 'rgba(80,86,70,.6)'; c.lineWidth = Math.max(1, R * .01);
    c.beginPath(); c.arc(cx, cy, R * .92, 0, 7); c.stroke();
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2, l = i % 4 === 0 ? R * .07 : R * .035;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * R * .92, cy + Math.sin(a) * R * .92);
      c.lineTo(cx + Math.cos(a) * (R * .92 - l), cy + Math.sin(a) * (R * .92 - l));
      c.stroke();
    }
  }
  if (seals.silk) {
    c.strokeStyle = '#c9a24a'; c.lineWidth = Math.max(1.5, R * .035); c.lineCap = 'round';
    c.beginPath(); c.moveTo(cx - R * .1, cy - R * .95); c.quadraticCurveTo(cx - R * .4, cy - R * 1.5, cx - R * .18, cy - R * 1.6); c.stroke();
    c.beginPath(); c.moveTo(cx + R * .1, cy - R * .95); c.quadraticCurveTo(cx + R * .42, cy - R * 1.45, cx + R * .2, cy - R * 1.58); c.stroke();
    c.lineWidth = Math.max(1.2, R * .025);
    c.beginPath(); c.arc(cx - R * .09, cy - R * 1.02, R * .09, 0, 7); c.stroke();
    c.beginPath(); c.arc(cx + R * .09, cy - R * 1.02, R * .09, 0, 7); c.stroke();
  }
  c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = Math.max(1, R * .02);
  c.beginPath(); c.arc(cx, cy, R * .97, Math.PI * 1.05, Math.PI * 1.45); c.stroke();
}

/* ================= 《远帆杂记》预言 ================= */
const PROPHECY_PRESETS = [
  { label: '银翼凌空 · 民航客机', text: '四百年后，京师南郊有白铁巨鸟起落，腹容数百人，穿云破雾，一昼夜便能从北京飞抵欧罗巴。' },
  { label: '方寸传音 · 智能手机', text: '四百年后，京城百姓人人掌中有一块巴掌大的琉璃薄片，无需快马驿站，隔着万里重洋便能瞬间看见彼此的笑脸、查阅天下群书。' },
  { label: '星槎巡天 · 空间站', text: '四百年后，中国人把赵铁山那样的「火龙出水」造得比正阳门城楼还高，直冲九天之外，在群星之间建起了真正的「天宫」，由北京城的格物学者日夜遥测。' }
];
function showProphecy() {
  setPortrait(null);
  shopLayer.classList.remove('can-tap');
  hide(dlgWrap); hide(choiceWrap);
  $('prophecyOut').textContent = ''; $('prophecyInput').value = '';
  hide($('btnProphecyNext'));
  const box = $('prophecyChoices'); box.innerHTML = '';
  PROPHECY_PRESETS.forEach(p => {
    const b = document.createElement('button');
    b.className = 'choice-btn'; b.textContent = p.label;
    b.onclick = () => submitProphecy(p.text);
    box.appendChild(b);
  });
  show($('prophecyWrap'));
}
function submitProphecy(text) {
  prophecyText = text;
  $('prophecyOut').textContent = text;
  show($('btnProphecyNext'));
}
function submitProphecyFree() {
  const v = $('prophecyInput').value.trim().slice(0, 40);
  if (!v) { $('prophecyInput').focus(); return; }
  submitProphecy('四百年后，京师有「' + v + '」一物，其用之妙，非常人所能测。虽近妄言，姑记之以待来者。');
}

/* ================= 泡茶操作环节 ================= */
let brewStep = 0, heatRAF = 0, heatPos = 0, heatDir = 1;
function showBrew() {
  setPortrait(null);
  shopLayer.classList.remove('can-tap');
  hide(dlgWrap); hide(choiceWrap);
  brewStep = 0; miniResult.textContent = '';
  miniDesc.textContent = '先撮一撮散茶，投进壶里。';
  hide(heatWrap); show(miniWrap);
  refreshBrewButtons();
}
function refreshBrewButtons() {
  [...miniSteps.children].forEach((b, i) => {
    b.className = i < brewStep ? 'done' : (i === brewStep ? 'cur' : '');
    b.disabled = i !== brewStep;
  });
}
function startHeat() {
  show(heatWrap); heatPos = 0; heatDir = 1;
  const tick = () => {
    heatPos += heatDir * 1.25;
    if (heatPos >= 100) { heatPos = 100; heatDir = -1; }
    if (heatPos <= 0) { heatPos = 0; heatDir = 1; }
    heatNeedle.style.left = heatPos + '%';
    heatRAF = requestAnimationFrame(tick);
  };
  tick();
}
function stopHeat() { if (heatRAF) cancelAnimationFrame(heatRAF); heatRAF = 0; }
function onBrewClick(i) {
  if (i !== brewStep) return;
  if (i === 0) { miniDesc.textContent = '散茶入壶，不必碾末、不必过罗。'; brewStep = 1; refreshBrewButtons(); }
  else if (i === 1) { miniDesc.textContent = '提壶注水，沸水直冲。白汽腾起，叶片慢慢舒开。'; brewStep = 2; refreshBrewButtons(); }
  else if (i === 2) { miniDesc.textContent = '候汤 —— 水太烫、泡太久，茶汤发苦。看准火候再出汤。'; brewStep = 3; refreshBrewButtons(); startHeat(); }
  else if (i === 3) {
    stopHeat();
    const good = heatPos >= 38 && heatPos <= 62;
    miniResult.textContent = good ? '出汤及时，入口清甘。' : '出汤晚了些，茶汤微苦 —— 掌柜笑着又给你续了一盏。';
    miniDesc.textContent = good ? '水温刚好，出汤及时。' : '水太烫、泡太久，茶汤发苦。';
    brewStep = 4; refreshBrewButtons();
    setTimeout(() => { hide(miniWrap); nextStep(); }, 1500);
  }
}

/* ================= 事件 ================= */
function bindEvents() {
  curtain.addEventListener('click', advanceCurtain);
  if ($('btnSkipToCh2')) {
    $('btnSkipToCh2').addEventListener('pointerdown', e => e.stopPropagation());
    $('btnSkipToCh2').addEventListener('click', e => { e.stopPropagation(); jumpToChapter2(); });
  }
  shopLayer.addEventListener('click', e => {
    if (phase !== 'shop') return;
    if (e.target.closest('button, input, a, .choice-wrap, .mini-wrap, .mask')) return;
    if (dlgWrap.classList.contains('hidden')) return;
    if (!cardMask.classList.contains('hidden') || !$('jadePanel').classList.contains('hidden') || !$('prophecyWrap').classList.contains('hidden')) return;
    nextStep();
  });
  $('btnNext').addEventListener('click', nextStep);
  $('btnSkip').addEventListener('click', skipDialogue);
  $('btnLeave').addEventListener('click', finishShop);
  $('btnCardClose').addEventListener('click', closeCard);
  $('waypoint').addEventListener('click', gotoNext);
  shopHint.addEventListener('click', e => { e.stopPropagation(); if (nearby) enterShop(nearby.id); });
  if ($('wellHint')) $('wellHint').addEventListener('click', e => { e.stopPropagation(); if (wellNear) openWell(); });
  document.querySelectorAll('#timeSwitch .vs-btn').forEach(b => {
    b.addEventListener('click', e => { e.stopPropagation(); setTimeMode(b.dataset.time); });
  });
  $('btnEpilogue').addEventListener('click', () => {
    if (phase !== 'street') return;
    phase = 'epilogue'; paused = true; hide(hud);
    beginCurtain(D.lantern, 'dark', 'ch3');
  });
  $('jadeBtn').addEventListener('click', e => { e.stopPropagation(); clearKeys(); updateJade(); show($('jadePanel')); });
  $('jadeClose').addEventListener('click', () => hide($('jadePanel')));
  $('jadePanel').addEventListener('click', e => { if (e.target === $('jadePanel')) hide($('jadePanel')); });
  $('btnProphecyGo').addEventListener('click', submitProphecyFree);
  $('btnProphecyNext').addEventListener('click', () => { hide($('prophecyWrap')); nextStep(); });
  [...miniSteps.children].forEach(b => b.addEventListener('click', () => onBrewClick(+b.dataset.step)));

  const keyMap = { KeyW: 'W', ArrowUp: 'W', KeyS: 'S', ArrowDown: 'S', KeyA: 'A', ArrowLeft: 'A', KeyD: 'D', ArrowRight: 'D' };
  document.querySelectorAll('[data-gait]').forEach(button => {
    button.addEventListener('click', () => selectGait(button.dataset.gait));
  });
  const gaitKeys = { Digit1: 'walk', Digit2: 'brisk', Digit3: 'hop' };
  window.addEventListener('keydown', e => {
    if (!$('jadePanel').classList.contains('hidden')) {
      if (e.code === 'Escape') hide($('jadePanel'));
      return;
    }
    if (!$('prophecyWrap').classList.contains('hidden')) {
      if (e.code === 'Enter') { e.preventDefault(); submitProphecyFree(); }
      return;
    }
    if (keyMap[e.code] && phase === 'street') { e.preventDefault(); keys[keyMap[e.code]] = true; }
    if (phase === 'street' && gaitKeys[e.code] && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault(); selectGait(gaitKeys[e.code]);
    }
    if (e.code === 'KeyE' && phase === 'street' && nearby) enterShop(nearby.id);
    if (e.code === 'KeyE' && phase === 'street' && !nearby && wellNear) openWell();
    if (e.code === 'KeyT' && phase === 'street') { e.preventDefault(); setTimeMode(); }
    if (e.code === 'Space' && phase === 'street') {
      e.preventDefault();
      yawTarget = player ? player.rotation.y : 0;
      pitchTarget = DEFAULT_CAM_PITCH;
    }
    if ((e.code === 'Space' || e.code === 'Enter') && phase === 'shop') {
      if (!cardMask.classList.contains('hidden')) { hide(cardMask); nextStep(); }
      else if (!miniWrap.classList.contains('hidden')) { /* 操作环节需点击 */ }
      else if (!dlgWrap.classList.contains('hidden')) nextStep();
    }
    if (phase === 'intro' || phase === 'streetIntro') {
      if (e.code === 'F2') { e.preventDefault(); jumpToChapter2(); return; }
    }
    if (phase === 'intro' || phase === 'streetIntro' || phase === 'epilogue') {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); advanceCurtain(); }
    }
  });
  window.addEventListener('keyup', e => { if (keyMap[e.code]) keys[keyMap[e.code]] = false; });
  window.addEventListener('blur', clearKeys);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearKeys(); });

  let down = false, dragged = false, sx = 0, sy = 0, lastX = 0, lastY = 0, pid = null;
  viewport.addEventListener('contextmenu', e => { if (phase === 'street') e.preventDefault(); });
  window.addEventListener('pointerdown', e => {
    if (phase !== 'street' || e.target.closest('button, .shop-tag, .shop-hint, #joyWrap, #joyTurns, #timeSwitch, #floorNav')) return;
    down = true; dragged = false; pid = e.pointerId;
    sx = lastX = e.clientX; sy = lastY = e.clientY;
  });
  window.addEventListener('pointermove', e => {
    if (!down || e.pointerId !== pid) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 8) dragged = true;
    if (!dragged) return;
    if (stairWalk) stairCamHold = 2.0;
    yawTarget += dx * .0052;
    pitchTarget = clamp(pitchTarget + dy * .0042, -0.56, 0.62);
  });
  // 锁定固定比例第三人称视角：彻底禁止滚轮放大或缩小
  window.addEventListener('wheel', e => {
    if (phase === 'street') e.preventDefault();
  }, { passive: false });
  window.addEventListener('pointerup', e => {
    if (!down || e.pointerId !== pid) return;
    down = false; pid = null;
    if (dragged || e.target.closest('button, .shop-tag, .shop-hint, #joyWrap, #timeSwitch')) return;
    ndc.x = (e.clientX / innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / innerHeight) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(hitMeshes, false)[0];
    if (hit) enterShop(hit.object.userData.shopId);
    else if (wellHits.length && raycaster.intersectObjects(wellHits, false)[0]) openWell();
  });
  window.addEventListener('pointercancel', () => { down = false; pid = null; });

  // 王者荣耀风格 360° 圆形摇杆 + 左右视角旋转钮（鼠标与触屏通用）
  const joyEl = $('joystick'), joyKnob = $('joyKnob');
  if (joyEl && joyKnob) {
    let joyPid = null;
    const maxR = 38;
    const setJoy = (clientX, clientY) => {
      const r = joyEl.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = clientX - cx, dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = dx / dist * maxR; dy = dy / dist * maxR; }
      joyKnob.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0)';
      joyX = dx / maxR;
      joyY = -dy / maxR;
    };
    const resetJoy = () => {
      joyPid = null; joyX = 0; joyY = 0;
      joyEl.classList.remove('active');
      joyKnob.style.transform = 'translate3d(0,0,0)';
    };
    joyEl.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      joyPid = e.pointerId;
      joyEl.classList.add('active');
      if (joyEl.setPointerCapture) joyEl.setPointerCapture(e.pointerId);
      setJoy(e.clientX, e.clientY);
    });
    joyEl.addEventListener('pointermove', e => {
      if (e.pointerId !== joyPid) return;
      e.preventDefault(); setJoy(e.clientX, e.clientY);
    });
    joyEl.addEventListener('pointerup', e => { if (e.pointerId === joyPid) resetJoy(); });
    joyEl.addEventListener('pointercancel', e => { if (e.pointerId === joyPid) resetJoy(); });
  }
  const bindTurn = (id, isLeft) => {
    const el = $(id); if (!el) return;
    const on = e => { e.preventDefault(); e.stopPropagation(); el.classList.add('on'); if (isLeft) turnL = true; else turnR = true; };
    const off = () => { el.classList.remove('on'); if (isLeft) turnL = false; else turnR = false; };
    el.addEventListener('pointerdown', on);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => el.addEventListener(ev, off));
  };
  bindTurn('joyTurnL', true);
  bindTurn('joyTurnR', false);

  window.addEventListener('resize', () => {
    if (!renderer) return;
    resizeStreet();
  });
}
function showEndCard() {
  phase = 'end'; show(curtain);
  curtain.style.background = '#171310';
  curtainInner.innerHTML = '<h1 class="c-title" style="font-size:clamp(24px,4vw,44px)">王朝有终，文化不泯</h1>' +
    '<div class="c-sub">全篇完 · 四章 · 五印玉扣</div>' +
    '<p class="c-line" style="margin-top:40px">点击任意处，重新走一遍这座北京城。</p>';
  curtainNext.textContent = '';
  curtain.dataset.next = 'restart';
  curtain.onclick = () => location.reload();
}

/* ================= 启动 ================= */
let streetStatus = '正在载入街景…';
function streetStage(message) {
  streetStatus = message;
  if (phase === 'loading') curtainNext.textContent = message;
}
function prepareStreet() {
  if (!streetReady) streetReady = loadStreet().catch(err => {
    window.__GAME_BOOT__.fail('街景未能完整载入，请重新打开游戏。', err);
    return false;
  });
  return streetReady;
}
async function loadStreet() {
  buildStreet();
  makeTags();
  camera.position.set(0, 3.40, -39.85);
  camera.lookAt(0, 1.28, -34.0);
  D.shops.filter(s => s.glb).forEach(cfg => {
    buildingLoads.push(placeShopGLB(cfg));
  });
  glbLoads.push(placeWellGLB(WELL_X, WELL_Z));
  getSharedDracoLoader();
  glbLoads.push(loadStreetPreview());
  const buildings = Promise.allSettled(buildingLoads);
  const people = Promise.allSettled(walkerLoads);
  buildingLoads.length = walkerLoads.length = 0;
  let done = 0;
  await Promise.all(glbLoads.map(p => p.then(() => {
    streetStage('正在载入街景 · ' + (++done) + '/' + glbLoads.length);
  })));
  glbLoads.length = 0;
  streetStage('即将进入京师…');
  updateDistanceCulling(1);
  renderStreet();
  // 在幕布后决定三维画布分辨率，避免行走中重建显存缓冲区。
  const times = [];
  for (let i = 0; i < 6; i++) {
    const now = await new Promise(resolve => requestAnimationFrame(resolve));
    times.push(now);
    renderStreet();
  }
  const intervals = times.slice(2).map((t, i) => t - times[i + 1]).sort((a, b) => a - b);
  if (intervals[2] > 35) {
    renderScale = .85;
    resizeStreet();
    renderStreet();
  }
  streamDetails = true;
  pumpModels();
  loadStreetLight().catch(console.error);
  buildings.then(() => T.__warmStreetBVH()).catch(console.error);
  Promise.all([buildings, people]).then(() => drawQueue).then(prepareWalkerDraws)
    .catch(console.error).finally(() => meshWorker?.terminate());
  requestAnimationFrame(animate);
  return true;
}
function init() {
  beginCurtain(D.intro, 'dark', 'montage');
  bindEvents();
  updateJade();
  window.__demo = {
    enterShop, gotoNext, clearKeys, openWell, setTimeMode,
    timeMode: () => timeMode,
    allShopIds: () => allShops().map(s => s.id),
    explored: () => [...explored],
    wellCount: () => wellHits.length, glbState: () => glbState,
    exteriorShops: () => exteriorShopBounds.map(b => ({ ...b })),
    exteriorBlocked: (x, z) => isExteriorShopBlocked(x, z),
    hasEnv: () => !!(scene && scene.environment),
    renderInfo: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    nearWell: () => { player.position.set(WELL_X + 2.2, 0, WELL_Z + 0.8); yawTarget = -0.4; yaw = -0.4; },
    nearTea: () => {
      const spot = hitSpots.find(item => item.id === 'tea');
      player.position.set(spot.pos.x + 2.6, 0, spot.pos.z);
      yawTarget = -Math.PI / 2; yaw = -Math.PI / 2;
    },
    teleport: (x, z, y) => { playerY = sampleGroundY(x, z, 0); player.position.set(x, playerY, z); if (y !== undefined) { yawTarget = y; yaw = y; } phase = 'street'; },
    dumpFurn: (id, detail) => {
      const root = scene.getObjectByName('shop-' + id);
      const out = [];
      if (!root) return out;
      root.updateMatrixWorld(true);
      root.children.forEach(g => {
        if (g.name !== 'furn-cluster') return;
        if (detail) {
          let hit = false; g.traverse(m => { if (m.isMesh && (m.userData.name || m.name).indexOf(detail) >= 0) hit = true; });
          if (hit) g.children.forEach(c => {
            const bb = new T.Box3().setFromObject(c);
            const lo = root.worldToLocal(new T.Vector3(bb.min.x, bb.min.y, bb.min.z)), hi = root.worldToLocal(new T.Vector3(bb.max.x, bb.max.y, bb.max.z));
            out.push({ child: c.userData.name || c.name, x: [+Math.min(lo.x, hi.x).toFixed(2), +Math.max(lo.x, hi.x).toFixed(2)], y: [+Math.min(lo.y, hi.y).toFixed(2), +Math.max(lo.y, hi.y).toFixed(2)], mat: c.material && c.material.name });
          });
          return;
        }
        const names = []; g.traverse(m => { if (m.isMesh) names.push(m.userData.name || m.name); });
        const b = new T.Box3().setFromObject(g);
        const lo = root.worldToLocal(new T.Vector3(b.min.x, b.min.y, b.min.z)), hi = root.worldToLocal(new T.Vector3(b.max.x, b.max.y, b.max.z));
        const lb = new T.Box3(lo.clone().min(hi), lo.clone().max(hi));
        out.push({ names: [...new Set(names)].slice(0, 3).join('|'), n: names.length, lx: [+lb.min.x.toFixed(2), +lb.max.x.toFixed(2)], ly: [+lb.min.y.toFixed(2), +lb.max.y.toFixed(2)], lz: [+lb.min.z.toFixed(2), +lb.max.z.toFixed(2)], px: +g.position.x.toFixed(2), pz: +g.position.z.toFixed(2) });
      });
      return out;
    },
    auditShops: () => {
      const out = {};
      scene.children.forEach(o => {
        if (o.name && o.name.indexOf('shop-') === 0) {
          o.updateMatrixWorld(true);
          const b = new T.Box3();
          o.traverse(c => { if (c.isMesh && c.visible) b.expandByObject(c); });
          const id = o.name.slice(5);
          const spot = hitSpots.find(h => h.id === id);
          out[id] = {
            minX: +b.min.x.toFixed(2), maxX: +b.max.x.toFixed(2),
            minY: +b.min.y.toFixed(2), maxY: +b.max.y.toFixed(2),
            minZ: +b.min.z.toFixed(2), maxZ: +b.max.z.toFixed(2),
            w: +(b.max.x - b.min.x).toFixed(2), d: +(b.max.z - b.min.z).toFixed(2), h: +(b.max.y - b.min.y).toFixed(2),
            clusters: o.userData._furnClusterCount || 0,
            door: spot ? { x: +spot.pos.x.toFixed(2), z: +spot.pos.z.toFixed(2) } : null
          };
        }
      });
      return out;
    },
    shadowOn: () => !!(renderer && renderer.shadowMap.enabled && sunLight && sunLight.castShadow),
    crankCount: () => wellCrank.length,
    wellScreen: () => { const v = new T.Vector3(WELL_X, 1.6, WELL_Z); v.project(camera); return { x: (v.x * .5 + .5) * innerWidth, y: (-v.y * .5 + .5) * innerHeight }; },
    state: () => ({ phase, visited: [...visited], nearby: nearby && nearby.id, queue: queue.length, yaw: +yaw.toFixed(2), camDist: +activeCamDist.toFixed(2), auto: !!autoTarget }),
    pos: () => ({ x: +player.position.x.toFixed(2), y: +player.position.y.toFixed(2), z: +player.position.z.toFixed(2), walkable: walkableMeshes.length, solidWalls: solidWallMeshes.length }),
    goEpilogue: () => { D.shops.forEach(s => visited.add(s.id)); $('visitCount').textContent = '5'; show($('btnEpilogue')); phase = 'street'; $('btnEpilogue').click(); },
    seals: () => Object.keys(seals),
    choice: () => storyChoice,
    prophecy: () => prophecyText,
    cur: () => { const c = seq[seqIdx]; return c ? { k: c.k, idx: seqIdx, len: seq.length, next: curtain.dataset.next, who: c.who, text: (c.text || c.q || c.prompt || c.main || '') .slice(0, 24) } : null; },
    skipIntro: async () => {
      let guard = 0;
      while (phase !== 'street' && phase !== 'loading' && guard++ < 400) {
        const c = seq[seqIdx];
        if (c && c.k === 'hold') c._done = true;
        if (c && c.k === 'card') { hide(cardMask); cardMask.dataset.from = ''; seqIdx++; continue; }
        advanceCurtain();
        if (phase === 'loading' && !(await streetReady)) return;
      }
    }
  };
  window.__GAME_BOOT__.ready();
  setTimeout(prepareStreet, 350);
}
function startStreetIntro() {
  phase = 'streetIntro'; paused = true;
  show(hud);
  beginCurtain(D.streetIntro, 'soft', 'walk');
}
// Let the static cover paint before constructing the 3D scene.
requestAnimationFrame(() => setTimeout(() => {
  try { init(); }
  catch (err) { window.__GAME_BOOT__.fail('街景未能初始化，请使用“启动游戏”打开或点击下方重试。', err); }
}, 0));
})();
