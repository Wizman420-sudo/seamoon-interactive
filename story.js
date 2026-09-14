(function(root){
'use strict';
const nodes={
 intro:{title:'推门而入',files:['intro'],duration:'37 秒',next:'lounge'},
 hall:{title:'进入走廊',files:['hall-entry'],duration:'19 秒',image:'hall',description:'主卧和次卧，先去哪里？',next:'hall'},
 returnHall:{title:'回到走廊',files:[],duration:'',image:'hall',description:'继续探索还没去过的房间。',next:'hall',navigation:true},
 master:{title:'去主卧',files:['master-1','master-2'],duration:'约 2 分 36 秒',image:'master',description:'推开主卧的门，进去看看。',next:'hall'},
 toilet:{title:'看看厕所',files:['toilet'],duration:'5 秒',image:'toilet',description:'从主卧出来，往厕所看一眼。',next:'hall',lockedText:'先探索主卧，出来后再看看'},
 guest:{title:'去次卧',files:['guest-entry'],duration:'约 1 分 24 秒',image:'guest',description:'看看次卧，再决定要不要踩那些东西。',next:'guest'},
 guestAction:{title:'踩平板和拉布布',files:['guest-action','guest-exit'],duration:'约 2 分 4 秒',image:'guest-action',description:'继续平板和拉布布这一段，然后离开房间。',next:'hall'},
 guestSkip:{title:'不踩，直接离开',files:['guest-exit'],duration:'6 秒',image:'guest-exit',description:'跳过踩物品的部分，直接走出次卧。',next:'hall'},
 returnLounge:{title:'回到客厅',files:['hall-exit'],duration:'10 秒',image:'cover',description:'先离开走廊，回客厅继续逛。',next:'lounge',navigation:true},
 dining:{title:'去餐桌',files:['dining-1','dining-2'],duration:'约 3 分 14 秒',image:'dining',description:'看看长桌上准备了什么。',next:'lounge'},
 tea:{title:'去茶几',files:['tea'],duration:'约 1 分 23 秒',image:'tea',description:'到沙发旁的小圆桌看看。',next:'lounge'},
 fridge:{title:'探索冰箱',files:['fridge'],duration:'约 1 分 47 秒',image:'fridge',description:'去厨房，再带点东西回来。',next:'lounge',lockedText:'先完成餐桌与茶几的探索'},
 ending:{title:'在沙发上休息',files:['ending'],duration:'23 秒',image:'cover',description:'结束这次来访。',next:'end'}
};
const ranges={intro:[17,54],'hall-entry':[54,73],'master-1':[73,153],'master-2':[153,229],toilet:[229,234],'guest-entry':[234,318],'guest-action':[318,436],'guest-exit':[442,448],'hall-exit':[448,458],'dining-1':[458,558],'dining-2':[558,652],tea:[656,739],fridge:[739,846],ending:[846,869.3]};
const initialState=()=>({done:[],place:'start'});
function available(state){const {done,place}=state,has=id=>done.includes(id);
 if(place==='start')return ['intro'];
 if(place==='end')return [];
 if(place==='guest')return ['guestAction','guestSkip'];
 if(place==='hall'){const ids=[];if(!has('master'))ids.push('master');if(has('master')&&!has('toilet'))ids.push('toilet');if(!has('guest'))ids.push('guest');ids.push('returnLounge');return ids;}
 const ids=['tea','dining'].filter(id=>!has(id));
 if(!has('hall'))ids.push('hall');else if(['master','toilet','guest'].some(id=>!has(id)))ids.push('returnHall');
 if(has('tea')&&has('dining')&&!has('fridge'))ids.push('fridge');
 if(has('fridge'))ids.push('ending');return ids;
}
function complete(state,id){if(!available(state).includes(id))throw new Error('当前路线不可选择');const n=nodes[id];return {done:n.navigation?[...state.done]:[...state.done,id],place:n.next};}
function locked(state){if(state.place==='lounge'&&!state.done.includes('fridge')&&!available(state).includes('fridge'))return ['fridge'];if(state.place==='hall'&&!state.done.includes('master'))return ['toilet'];return [];}
root.Story={nodes,ranges,source:'https://seamoon-game-20260914.oss-cn-chengdu.aliyuncs.com/original-1080p.mp4',initialState,available,complete,locked};if(typeof module!=='undefined')module.exports=root.Story;
})(globalThis);
