function e(e){let t=[],n=``,r=!1;for(let i=0;i<e.length;i+=1){let a=e[i];r?a===`"`&&e[i+1]===`"`?(n+=`"`,i+=1):a===`"`?r=!1:n+=a:a===`"`?r=!0:a===`,`?(t.push(n),n=``):n+=a}return t.push(n),t}function t(t){let n=new Map,r=t.split(/\r?\n/).filter(e=>e.trim().length>0);if(r.length===0)return n;let i=e(r[0]),a=e=>i.indexOf(e),o=a(`placeId`),s=a(`gbCode`),c=a(`name`),l=a(`adm2ShapeId`),u=a(`adm2ShapeName`);if(o<0||l<0)return n;for(let t=1;t<r.length;t+=1){let i=e(r[t]),a=i[o]?.trim()??``,d=i[l]?.trim()??``;a&&d&&n.set(a,{placeId:a,gbCode:i[s]?.trim()??``,name:i[c]?.trim()??``,adm2ShapeId:d,adm2ShapeName:i[u]?.trim()??``})}return n}var n=null;function r(){return n||=t(`placeId,gbCode,name,level,parentCode,codeSource,nameSource,codeYear,nameYear,boundaryYear,adm2ShapeId,adm2ShapeName,note
place:cn-110000,110000,北京市,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-110101,110101,东城区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110102,110102,西城区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110105,110105,朝阳区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；今政区县级去调拼音不唯一，拒绝匹配
place:cn-110106,110106,丰台区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110107,110107,石景山区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110108,110108,海淀区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110109,110109,门头沟区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110111,110111,房山区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110112,110112,通州区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；今政区县级去调拼音不唯一，拒绝匹配
place:cn-110113,110113,顺义区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110114,110114,昌平区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110115,110115,大兴区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110116,110116,怀柔区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110117,110117,平谷区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110118,110118,密云区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-110119,110119,延庆区,county,110000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 110100 → 110000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120000,120000,天津市,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-120101,120101,和平区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；今政区县级去调拼音不唯一，拒绝匹配
place:cn-120102,120102,河东区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；今政区县级去调拼音不唯一，拒绝匹配
place:cn-120103,120103,河西区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120104,120104,南开区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120105,120105,河北区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120106,120106,红桥区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120110,120110,东丽区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120111,120111,西青区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120112,120112,津南区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120113,120113,北辰区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120114,120114,武清区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120115,120115,宝坻区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120116,120116,滨海新区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120117,120117,宁河区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120118,120118,静海区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-120119,120119,蓟州区,county,120000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 120100 → 120000；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130000,130000,河北省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-130100,130100,石家庄市,prefecture,130000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-130102,130102,长安区,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130104,130104,桥西区,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130105,130105,新华区,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130107,130107,井陉矿区,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130108,130108,裕华区,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130109,130109,藁城区,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130110,130110,鹿泉区,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130111,130111,栾城区,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130121,130121,井陉县,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130123,130123,正定县,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19397285057030,Zhengdingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhengdingxian
place:cn-130125,130125,行唐县,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B58371513472148,Xingtangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xingtangxian
place:cn-130126,130126,灵寿县,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95887002471957,Lingshouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lingshouxian
place:cn-130127,130127,高邑县,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130128,130128,深泽县,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130129,130129,赞皇县,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130130,130130,无极县,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92700741958693,Wujixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wujixian
place:cn-130131,130131,平山县,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130132,130132,元氏县,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66013638365038,Yuanshixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuanshixian
place:cn-130133,130133,赵县,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B16970659563174,Zhaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhaoxian
place:cn-130181,130181,辛集市,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45820941167845,Xinjishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinjishi
place:cn-130183,130183,晋州市,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-130184,130184,新乐市,county,130100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71216121267542,Xinleshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinleshi
place:cn-130200,130200,唐山市,prefecture,130000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-130202,130202,路南区,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130203,130203,路北区,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130204,130204,古冶区,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130205,130205,开平区,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130207,130207,丰南区,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130208,130208,丰润区,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130209,130209,曹妃甸区,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130224,130224,滦南县,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-130225,130225,乐亭县,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B26763632681669,Letingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Letingxian
place:cn-130227,130227,迁西县,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-130229,130229,玉田县,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130281,130281,遵化市,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130283,130283,迁安市,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B69801287390069,Qiananshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qiananshi
place:cn-130284,130284,滦州市,county,130200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130300,130300,秦皇岛市,prefecture,130000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-130302,130302,海港区,county,130300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130303,130303,山海关区,county,130300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130304,130304,北戴河区,county,130300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130306,130306,抚宁区,county,130300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130321,130321,青龙满族自治县,county,130300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43165756519885,Qinglongmanzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qinglongmanzuzizhixian
place:cn-130322,130322,昌黎县,county,130300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9681816955607,Changlixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changlixian
place:cn-130324,130324,卢龙县,county,130300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4344290320214,Lulongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lulongxian
place:cn-130400,130400,邯郸市,prefecture,130000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-130402,130402,邯山区,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130403,130403,丛台区,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130404,130404,复兴区,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130406,130406,峰峰矿区,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130407,130407,肥乡区,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130408,130408,永年区,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130423,130423,临漳县,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130424,130424,成安县,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95269391851003,Chenganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chenganxian
place:cn-130425,130425,大名县,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91301275454086,Damingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Damingxian
place:cn-130426,130426,涉县,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-130427,130427,磁县,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9304528417696,Cixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Cixian
place:cn-130430,130430,邱县,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64081958226369,Qiuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qiuxian
place:cn-130431,130431,鸡泽县,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130432,130432,广平县,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45878553037763,Guangpingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guangpingxian
place:cn-130433,130433,馆陶县,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64442957752259,Guantaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guantaoxian
place:cn-130434,130434,魏县,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130435,130435,曲周县,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24882340673968,Quzhouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Quzhouxian
place:cn-130481,130481,武安市,county,130400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78609951456513,Wuanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuanshi
place:cn-130500,130500,邢台市,prefecture,130000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-130502,130502,襄都区,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130503,130503,信都区,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130505,130505,任泽区,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130506,130506,南和区,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130522,130522,临城县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77473010275224,Linchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linchengxian
place:cn-130523,130523,内丘县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B16258690311459,Neiqiuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Neiqiuxian
place:cn-130524,130524,柏乡县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130525,130525,隆尧县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51290893529729,Longyaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longyaoxian
place:cn-130528,130528,宁晋县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130529,130529,巨鹿县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B76152157086843,Juluxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Juluxian
place:cn-130530,130530,新河县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130531,130531,广宗县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130532,130532,平乡县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74264051584102,Pingxiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingxiangxian
place:cn-130533,130533,威县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130534,130534,清河县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130535,130535,临西县,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130581,130581,南宫市,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35904418947378,Nangongshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nangongshi
place:cn-130582,130582,沙河市,county,130500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B17867161339331,Shaheshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shaheshi
place:cn-130600,130600,保定市,prefecture,130000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-130602,130602,竞秀区,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130606,130606,莲池区,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130607,130607,满城区,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130608,130608,清苑区,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130609,130609,徐水区,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130623,130623,涞水县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84727014688033,Laishuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Laishuixian
place:cn-130624,130624,阜平县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130626,130626,定兴县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52451636784299,Dingxingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dingxingxian
place:cn-130627,130627,唐县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59002516276853,Tangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tangxian
place:cn-130628,130628,高阳县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48027257295245,Gaoyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaoyangxian
place:cn-130629,130629,容城县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86260962826974,Rongchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Rongchengxian
place:cn-130630,130630,涞源县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8665149309175,Laiyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Laiyuanxian
place:cn-130631,130631,望都县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130632,130632,安新县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20688362661640,Anxinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anxinxian
place:cn-130633,130633,易县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130634,130634,曲阳县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48796108703718,Quyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Quyangxian
place:cn-130635,130635,蠡县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130636,130636,顺平县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130637,130637,博野县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21011904878760,Boyexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Boyexian
place:cn-130638,130638,雄县,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36087518478347,Xiongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiongxian
place:cn-130681,130681,涿州市,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39788170688741,Zhuozhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhuozhoushi
place:cn-130682,130682,定州市,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70843634097749,Dingzhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dingzhoushi
place:cn-130683,130683,安国市,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B7444451912335,Anguoshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anguoshi
place:cn-130684,130684,高碑店市,county,130600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130700,130700,张家口市,prefecture,130000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-130702,130702,桥东区,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130703,130703,桥西区,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130705,130705,宣化区,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130706,130706,下花园区,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130708,130708,万全区,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130709,130709,崇礼区,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130722,130722,张北县,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74586174185496,Zhangbeixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhangbeixian
place:cn-130723,130723,康保县,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B28404307874661,Kangbaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kangbaoxian
place:cn-130724,130724,沽源县,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-130725,130725,尚义县,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92392502748538,Shangyixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shangyixian
place:cn-130726,130726,蔚县,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130727,130727,阳原县,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97070335713694,Yangyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yangyuanxian
place:cn-130728,130728,怀安县,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64978204094712,Huaianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huaianxian
place:cn-130730,130730,怀来县,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41187046911697,Huailaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huailaixian
place:cn-130731,130731,涿鹿县,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21512782047125,Zhuoluxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhuoluxian
place:cn-130732,130732,赤城县,county,130700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130800,130800,承德市,prefecture,130000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-130802,130802,双桥区,county,130800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130803,130803,双滦区,county,130800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130804,130804,鹰手营子矿区,county,130800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130821,130821,承德县,county,130800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45953294841051,Chengdexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chengdexian
place:cn-130822,130822,兴隆县,county,130800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83634722552305,Xinglongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinglongxian
place:cn-130824,130824,滦平县,county,130800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78610390708344,Luanpingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luanpingxian
place:cn-130825,130825,隆化县,county,130800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35501076254176,Longhuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longhuaxian
place:cn-130826,130826,丰宁满族自治县,county,130800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21539803830882,Fengningmanzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fengningmanzuzizhixian
place:cn-130827,130827,宽城满族自治县,county,130800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20323770219280,Kuanchengmanzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kuanchengmanzuzizhixian
place:cn-130828,130828,围场满族蒙古族自治县,county,130800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130881,130881,平泉市,county,130800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130900,130900,沧州市,prefecture,130000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-130902,130902,新华区,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130903,130903,运河区,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130921,130921,沧县,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130922,130922,青县,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57492284435715,Qingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingxian
place:cn-130923,130923,东光县,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82150177084912,Dongguangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongguangxian
place:cn-130924,130924,海兴县,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5131093529483,Haixingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Haixingxian
place:cn-130925,130925,盐山县,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-130926,130926,肃宁县,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130927,130927,南皮县,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B714584663018,Nanpixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanpixian
place:cn-130928,130928,吴桥县,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B18626458296265,Wuqiaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuqiaoxian
place:cn-130929,130929,献县,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B87149259927291,Xianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xianxian
place:cn-130930,130930,孟村回族自治县,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-130981,130981,泊头市,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36890628103019,Botoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Botoushi
place:cn-130982,130982,任丘市,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12009758175917,Renqiushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Renqiushi
place:cn-130983,130983,黄骅市,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B42311251295370,Huanghuashi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huanghuashi
place:cn-130984,130984,河间市,county,130900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90293274121417,Hejianshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hejianshi
place:cn-131000,131000,廊坊市,prefecture,130000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-131002,131002,安次区,county,131000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-131003,131003,广阳区,county,131000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-131022,131022,固安县,county,131000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-131023,131023,永清县,county,131000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B431696373370,Yongqingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongqingxian
place:cn-131024,131024,香河县,county,131000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-131025,131025,大城县,county,131000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-131026,131026,文安县,county,131000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21727756292013,Wenanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wenanxian
place:cn-131028,131028,大厂回族自治县,county,131000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38375506939997,Dachanghuizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dachanghuizuzizhixian
place:cn-131081,131081,霸州市,county,131000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-131082,131082,三河市,county,131000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-131100,131100,衡水市,prefecture,130000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-131102,131102,桃城区,county,131100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-131103,131103,冀州区,county,131100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-131121,131121,枣强县,county,131100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-131122,131122,武邑县,county,131100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-131123,131123,武强县,county,131100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19731807948045,Wuqiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuqiangxian
place:cn-131124,131124,饶阳县,county,131100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52385226353354,Raoyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Raoyangxian
place:cn-131125,131125,安平县,county,131100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86070890642714,Anpingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anpingxian
place:cn-131126,131126,故城县,county,131100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-131127,131127,景县,county,131100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-131128,131128,阜城县,county,131100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B58910105343507,Fuchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fuchengxian
place:cn-131182,131182,深州市,county,131100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90274183162284,Shenzhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shenzhoushi
place:cn-140000,140000,山西省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-140100,140100,太原市,prefecture,140000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-140105,140105,小店区,county,140100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140106,140106,迎泽区,county,140100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140107,140107,杏花岭区,county,140100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140108,140108,尖草坪区,county,140100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140109,140109,万柏林区,county,140100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140110,140110,晋源区,county,140100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140121,140121,清徐县,county,140100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20312830598748,Qingxuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingxuxian
place:cn-140122,140122,阳曲县,county,140100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85380682745086,Yangquxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yangquxian
place:cn-140123,140123,娄烦县,county,140100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14545081951484,Loufanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Loufanxian
place:cn-140181,140181,古交市,county,140100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51414725464738,Gujiaoshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gujiaoshi
place:cn-140200,140200,大同市,prefecture,140000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-140212,140212,新荣区,county,140200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140213,140213,平城区,county,140200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140214,140214,云冈区,county,140200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140215,140215,云州区,county,140200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140221,140221,阳高县,county,140200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56009771546670,Yanggaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yanggaoxian
place:cn-140222,140222,天镇县,county,140200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3191374563012,Tianzhenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tianzhenxian
place:cn-140223,140223,广灵县,county,140200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39016833946044,Guanglingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guanglingxian
place:cn-140224,140224,灵丘县,county,140200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B40893074531013,Lingqiuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lingqiuxian
place:cn-140225,140225,浑源县,county,140200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47591156995264,Hunyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hunyuanxian
place:cn-140226,140226,左云县,county,140200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83242831667853,Zuoyunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zuoyunxian
place:cn-140300,140300,阳泉市,prefecture,140000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-140302,140302,城区,county,140300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-140303,140303,矿区,county,140300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140311,140311,郊区,county,140300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-140321,140321,平定县,county,140300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-140322,140322,盂县,county,140300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140400,140400,长治市,prefecture,140000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-140403,140403,潞州区,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140404,140404,上党区,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140405,140405,屯留区,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140406,140406,潞城区,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-140423,140423,襄垣县,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B42815221346034,Xiangyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiangyuanxian
place:cn-140425,140425,平顺县,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90730170120339,Pingshunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingshunxian
place:cn-140426,140426,黎城县,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12713301916629,Lichengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lichengxian
place:cn-140427,140427,壶关县,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88337115455465,Huguanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huguanxian
place:cn-140428,140428,长子县,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140429,140429,武乡县,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75868249170069,Wuxiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuxiangxian
place:cn-140430,140430,沁县,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84162096251183,Qinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qinxian
place:cn-140431,140431,沁源县,county,140400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9202150871348,Qinyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qinyuanxian
place:cn-140500,140500,晋城市,prefecture,140000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-140502,140502,城区,county,140500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-140521,140521,沁水县,county,140500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B80114176368355,Qinshuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qinshuixian
place:cn-140522,140522,阳城县,county,140500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51290588380796,Yangchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yangchengxian
place:cn-140524,140524,陵川县,county,140500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-140525,140525,泽州县,county,140500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140581,140581,高平市,county,140500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56366929075393,Gaopingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaopingshi
place:cn-140600,140600,朔州市,prefecture,140000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-140602,140602,朔城区,county,140600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140603,140603,平鲁区,county,140600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B30245146594841,Pingluqu,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingluqu
place:cn-140621,140621,山阴县,county,140600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79289816536365,Shanyinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shanyinxian
place:cn-140622,140622,应县,county,140600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-140623,140623,右玉县,county,140600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47458631876415,Youyuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Youyuxian
place:cn-140681,140681,怀仁市,county,140600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140700,140700,晋中市,prefecture,140000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-140702,140702,榆次区,county,140700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140703,140703,太谷区,county,140700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140721,140721,榆社县,county,140700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B13887697009949,Yushexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yushexian
place:cn-140722,140722,左权县,county,140700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B32180870378102,Zuoquanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zuoquanxian
place:cn-140723,140723,和顺县,county,140700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62602929419488,Heshunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Heshunxian
place:cn-140724,140724,昔阳县,county,140700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36814978882729,Xiyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiyangxian
place:cn-140725,140725,寿阳县,county,140700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82739268949282,Shouyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shouyangxian
place:cn-140727,140727,祁县,county,140700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-140728,140728,平遥县,county,140700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94693859337976,Pingyaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingyaoxian
place:cn-140729,140729,灵石县,county,140700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B67188262911691,Lingshixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lingshixian
place:cn-140781,140781,介休市,county,140700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B13106762197059,Jiexiushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiexiushi
place:cn-140800,140800,运城市,prefecture,140000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-140802,140802,盐湖区,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140821,140821,临猗县,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-140822,140822,万荣县,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B27489011003174,Wanrongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wanrongxian
place:cn-140823,140823,闻喜县,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B33861937081684,Wenxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wenxixian
place:cn-140824,140824,稷山县,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61193435175640,Jishanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jishanxian
place:cn-140825,140825,新绛县,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61470591992739,Xinjiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinjiangxian
place:cn-140826,140826,绛县,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B68707902830415,Jiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiangxian
place:cn-140827,140827,垣曲县,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B69361090867285,Yuanquxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuanquxian
place:cn-140828,140828,夏县,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B28146064538496,Xiaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiaxian
place:cn-140829,140829,平陆县,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99867509318297,Pingluxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingluxian
place:cn-140830,140830,芮城县,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140881,140881,永济市,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21670105101896,Yongjishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongjishi
place:cn-140882,140882,河津市,county,140800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140900,140900,忻州市,prefecture,140000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-140902,140902,忻府区,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-140921,140921,定襄县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20523218306547,Dingxiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dingxiangxian
place:cn-140922,140922,五台县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25901389644187,Wutaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wutaixian
place:cn-140923,140923,代县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B13851932381153,Daixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Daixian
place:cn-140924,140924,繁峙县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140925,140925,宁武县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36024726749536,Ningwuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ningwuxian
place:cn-140926,140926,静乐县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94560102081669,Jinglexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinglexian
place:cn-140927,140927,神池县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140928,140928,五寨县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-140929,140929,岢岚县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14099379980458,Kelanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kelanxian
place:cn-140930,140930,河曲县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70463469741157,Hequxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hequxian
place:cn-140931,140931,保德县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54112477188231,Baodexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baodexian
place:cn-140932,140932,偏关县,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71449682154252,Pianguanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pianguanxian
place:cn-140981,140981,原平市,county,140900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85778198402865,Yuanpingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuanpingshi
place:cn-141000,141000,临汾市,prefecture,140000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-141002,141002,尧都区,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-141021,141021,曲沃县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9812146103623,Quwoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Quwoxian
place:cn-141022,141022,翼城县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35804698691087,Yichengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yichengxian
place:cn-141023,141023,襄汾县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47664278721307,Xiangfenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiangfenxian
place:cn-141024,141024,洪洞县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-141025,141025,古县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96905655226893,Guxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guxian
place:cn-141026,141026,安泽县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-141027,141027,浮山县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B49447258328013,Fushanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fushanxian
place:cn-141028,141028,吉县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-141029,141029,乡宁县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47232398571035,Xiangningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiangningxian
place:cn-141030,141030,大宁县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-141031,141031,隰县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-141032,141032,永和县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B40151722514837,Yonghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yonghexian
place:cn-141033,141033,蒲县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6303235377141,Puxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Puxian
place:cn-141034,141034,汾西县,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4659725270810,Fenxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fenxixian
place:cn-141081,141081,侯马市,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84769183327454,Houmashi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Houmashi
place:cn-141082,141082,霍州市,county,141000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B44584253435303,Huozhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huozhoushi
place:cn-141100,141100,吕梁市,prefecture,140000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-141102,141102,离石区,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-141121,141121,文水县,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34576616832621,Wenshuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wenshuixian
place:cn-141122,141122,交城县,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B32617547628105,Jiaochengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiaochengxian
place:cn-141123,141123,兴县,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B28437543476073,Xingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xingxian
place:cn-141124,141124,临县,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-141125,141125,柳林县,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57555767391170,Liulinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Liulinxian
place:cn-141126,141126,石楼县,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48166439477713,Shilouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shilouxian
place:cn-141127,141127,岚县,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95101267959154,Lanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lanxian
place:cn-141128,141128,方山县,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12011318732554,Fangshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fangshanxian
place:cn-141129,141129,中阳县,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-141130,141130,交口县,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B33864315724059,Jiaokouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiaokouxian
place:cn-141181,141181,孝义市,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85939476304748,Xiaoyishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiaoyishi
place:cn-141182,141182,汾阳市,county,141100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150000,150000,内蒙古自治区,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-150100,150100,呼和浩特市,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-150102,150102,新城区,county,150100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-150103,150103,回民区,county,150100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150104,150104,玉泉区,county,150100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150105,150105,赛罕区,county,150100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150121,150121,土默特左旗,county,150100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150122,150122,托克托县,county,150100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150123,150123,和林格尔县,county,150100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93625175463286,Helingeerxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Helingeerxian
place:cn-150124,150124,清水河县,county,150100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B631335600884,Qingshuihexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingshuihexian
place:cn-150125,150125,武川县,county,150100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150200,150200,包头市,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-150202,150202,东河区,county,150200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150203,150203,昆都仑区,county,150200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150204,150204,青山区,county,150200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-150205,150205,石拐区,county,150200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150206,150206,白云鄂博矿区,county,150200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150207,150207,九原区,county,150200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150221,150221,土默特右旗,county,150200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150222,150222,固阳县,county,150200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6490161611892,Guyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guyangxian
place:cn-150223,150223,达尔罕茂明安联合旗,county,150200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B17909208638027,Daerhanmaominganlianheqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Daerhanmaominganlianheqi
place:cn-150300,150300,乌海市,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-150302,150302,海勃湾区,county,150300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150303,150303,海南区,county,150300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150304,150304,乌达区,county,150300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150400,150400,赤峰市,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-150402,150402,红山区,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-150403,150403,元宝山区,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150404,150404,松山区,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150421,150421,阿鲁科尔沁旗,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B28695877218425,Alukeerqinqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Alukeerqinqi
place:cn-150422,150422,巴林左旗,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4549102365820,Balinzuoqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Balinzuoqi
place:cn-150423,150423,巴林右旗,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65428368000852,Balinyouqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Balinyouqi
place:cn-150424,150424,林西县,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-150425,150425,克什克腾旗,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61781573612206,Keshenketengqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Keshenketengqi
place:cn-150426,150426,翁牛特旗,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22648415427517,Wengniuteqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wengniuteqi
place:cn-150428,150428,喀喇沁旗,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150429,150429,宁城县,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65824385792838,Ningchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ningchengxian
place:cn-150430,150430,敖汉旗,county,150400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34095213471930,Aohanqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Aohanqi
place:cn-150500,150500,通辽市,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-150502,150502,科尔沁区,county,150500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150521,150521,科尔沁左翼中旗,county,150500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95858400881783,Keerqinzuoyizhongqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Keerqinzuoyizhongqi
place:cn-150522,150522,科尔沁左翼后旗,county,150500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75702344877030,Keerqinzuoyihouqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Keerqinzuoyihouqi
place:cn-150523,150523,开鲁县,county,150500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3517476181701,Kailuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kailuxian
place:cn-150524,150524,库伦旗,county,150500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94154852407414,Kulunqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kulunqi
place:cn-150525,150525,奈曼旗,county,150500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31406563178063,Naimanqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Naimanqi
place:cn-150526,150526,扎鲁特旗,county,150500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150581,150581,霍林郭勒市,county,150500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56398394923562,Huolinguoleshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huolinguoleshi
place:cn-150600,150600,鄂尔多斯市,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-150602,150602,东胜区,county,150600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150603,150603,康巴什区,county,150600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150621,150621,达拉特旗,county,150600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B68283317499250,Dalateqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dalateqi
place:cn-150622,150622,准格尔旗,county,150600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150623,150623,鄂托克前旗,county,150600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150624,150624,鄂托克旗,county,150600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150625,150625,杭锦旗,county,150600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83380661850476,Hangjinqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hangjinqi
place:cn-150626,150626,乌审旗,county,150600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94979203224281,Wushenqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wushenqi
place:cn-150627,150627,伊金霍洛旗,county,150600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3088754118842,Yijinhuoluoqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yijinhuoluoqi
place:cn-150700,150700,呼伦贝尔市,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-150702,150702,海拉尔区,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150703,150703,扎赉诺尔区,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150721,150721,阿荣旗,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92520018864052,Arongqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Arongqi
place:cn-150722,150722,莫力达瓦达斡尔族自治旗,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150723,150723,鄂伦春自治旗,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86600169878018,Elunchunzizhiqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Elunchunzizhiqi
place:cn-150724,150724,鄂温克族自治旗,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77637740681005,Ewenkezuzizhiqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ewenkezuzizhiqi
place:cn-150725,150725,陈巴尔虎旗,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82032886612970,Chenbaerhuqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chenbaerhuqi
place:cn-150726,150726,新巴尔虎左旗,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51527717601337,Xinbaerhuzuoqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinbaerhuzuoqi
place:cn-150727,150727,新巴尔虎右旗,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82709828135465,Xinbaerhuyouqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinbaerhuyouqi
place:cn-150781,150781,满洲里市,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B69502424824259,Manzhoulishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Manzhoulishi
place:cn-150782,150782,牙克石市,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150783,150783,扎兰屯市,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150784,150784,额尔古纳市,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150785,150785,根河市,county,150700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150800,150800,巴彦淖尔市,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-150802,150802,临河区,county,150800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150821,150821,五原县,county,150800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-150822,150822,磴口县,county,150800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79263520770816,Dengkouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dengkouxian
place:cn-150823,150823,乌拉特前旗,county,150800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50024648693467,Wulateqianqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wulateqianqi
place:cn-150824,150824,乌拉特中旗,county,150800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73146949110998,Wulatezhongqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wulatezhongqi
place:cn-150825,150825,乌拉特后旗,county,150800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97961566945863,Wulatehouqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wulatehouqi
place:cn-150826,150826,杭锦后旗,county,150800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6563591332882,Hangjinhouqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hangjinhouqi
place:cn-150900,150900,乌兰察布市,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-150902,150902,集宁区,county,150900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150921,150921,卓资县,county,150900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150922,150922,化德县,county,150900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97301454350730,Huadexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huadexian
place:cn-150923,150923,商都县,county,150900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-150924,150924,兴和县,county,150900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22182624504514,Xinghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinghexian
place:cn-150925,150925,凉城县,county,150900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38329795368035,Liangchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Liangchengxian
place:cn-150926,150926,察哈尔右翼前旗,county,150900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B193788097700,Chahaeryouyiqianqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chahaeryouyiqianqi
place:cn-150927,150927,察哈尔右翼中旗,county,150900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38490404484695,Chahaeryouyizhongqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chahaeryouyizhongqi
place:cn-150928,150928,察哈尔右翼后旗,county,150900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86551151627376,Chahaeryouyihouqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chahaeryouyihouqi
place:cn-150929,150929,四子王旗,county,150900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24544375432219,Siziwangqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Siziwangqi
place:cn-150981,150981,丰镇市,county,150900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71745014009476,Fengzhenshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fengzhenshi
place:cn-152200,152200,兴安盟,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-152201,152201,乌兰浩特市,county,152200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35052748065606,Wulanhaoteshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wulanhaoteshi
place:cn-152202,152202,阿尔山市,county,152200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-152221,152221,科尔沁右翼前旗,county,152200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29845184565126,Keerqinyouyiqianqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Keerqinyouyiqianqi
place:cn-152222,152222,科尔沁右翼中旗,county,152200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94258836786068,Keerqinyouyizhongqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Keerqinyouyizhongqi
place:cn-152223,152223,扎赉特旗,county,152200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-152224,152224,突泉县,county,152200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B49862163937258,Tuquanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tuquanxian
place:cn-152500,152500,锡林郭勒盟,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-152501,152501,二连浩特市,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84578587562532,Erlianhaoteshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Erlianhaoteshi
place:cn-152502,152502,锡林浩特市,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88620213203291,Xilinhaoteshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xilinhaoteshi
place:cn-152522,152522,阿巴嘎旗,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50417809016381,Abagaqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Abagaqi
place:cn-152523,152523,苏尼特左旗,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-152524,152524,苏尼特右旗,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-152525,152525,东乌珠穆沁旗,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70900834557546,Dongwuzhumuqinqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongwuzhumuqinqi
place:cn-152526,152526,西乌珠穆沁旗,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56985443636553,Xiwuzhumuqinqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiwuzhumuqinqi
place:cn-152527,152527,太仆寺旗,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B76051276542746,Taipusiqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Taipusiqi
place:cn-152528,152528,镶黄旗,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82302902278950,Xianghuangqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xianghuangqi
place:cn-152529,152529,正镶白旗,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22612364472373,Zhengxiangbaiqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhengxiangbaiqi
place:cn-152530,152530,正蓝旗,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24432249933156,Zhenglanqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhenglanqi
place:cn-152531,152531,多伦县,county,152500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97242903030707,Duolunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Duolunxian
place:cn-152900,152900,阿拉善盟,prefecture,150000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-152921,152921,阿拉善左旗,county,152900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45855584289295,Alashanzuoqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Alashanzuoqi
place:cn-152922,152922,阿拉善右旗,county,152900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71309875308299,Alashanyouqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Alashanyouqi
place:cn-152923,152923,额济纳旗,county,152900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82593256052894,Ejinaqi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ejinaqi
place:cn-210000,210000,辽宁省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-210100,210100,沈阳市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-210102,210102,和平区,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210103,210103,沈河区,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210104,210104,大东区,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210105,210105,皇姑区,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210106,210106,铁西区,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210111,210111,苏家屯区,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210112,210112,浑南区,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210113,210113,沈北新区,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210114,210114,于洪区,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210115,210115,辽中区,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210123,210123,康平县,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90955617897977,Kangpingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kangpingxian
place:cn-210124,210124,法库县,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35483694645083,Fakuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fakuxian
place:cn-210181,210181,新民市,county,210100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210200,210200,大连市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-210202,210202,中山区,county,210200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210203,210203,西岗区,county,210200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210204,210204,沙河口区,county,210200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210211,210211,甘井子区,county,210200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210212,210212,旅顺口区,county,210200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210213,210213,金州区,county,210200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210214,210214,普兰店区,county,210200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210224,210224,长海县,county,210200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-210281,210281,瓦房店市,county,210200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24476472807157,Wafangdianshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wafangdianshi
place:cn-210283,210283,庄河市,county,210200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B49602881017994,Zhuangheshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhuangheshi
place:cn-210300,210300,鞍山市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-210302,210302,铁东区,county,210300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210303,210303,铁西区,county,210300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210304,210304,立山区,county,210300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210311,210311,千山区,county,210300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210321,210321,台安县,county,210300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B53097851114152,Taianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Taianxian
place:cn-210323,210323,岫岩满族自治县,county,210300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210381,210381,海城市,county,210300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48345939826148,Haichengshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Haichengshi
place:cn-210400,210400,抚顺市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-210402,210402,新抚区,county,210400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210403,210403,东洲区,county,210400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210404,210404,望花区,county,210400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210411,210411,顺城区,county,210400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210421,210421,抚顺县,county,210400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210422,210422,新宾满族自治县,county,210400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73290715901358,Xinbinmanzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinbinmanzuzizhixian
place:cn-210423,210423,清原满族自治县,county,210400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64701323045966,Qingyuanmanzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingyuanmanzuzizhixian
place:cn-210500,210500,本溪市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-210502,210502,平山区,county,210500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210503,210503,溪湖区,county,210500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210504,210504,明山区,county,210500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210505,210505,南芬区,county,210500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210521,210521,本溪满族自治县,county,210500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24282650686841,Benximanzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Benximanzuzizhixian
place:cn-210522,210522,桓仁满族自治县,county,210500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21110522746519,Huanrenmanzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huanrenmanzuzizhixian
place:cn-210600,210600,丹东市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-210602,210602,元宝区,county,210600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210603,210603,振兴区,county,210600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210604,210604,振安区,county,210600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210624,210624,宽甸满族自治县,county,210600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84212700890694,Kuandianmanzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kuandianmanzuzizhixian
place:cn-210681,210681,东港市,county,210600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5451569144620,Donggangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Donggangshi
place:cn-210682,210682,凤城市,county,210600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210700,210700,锦州市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-210702,210702,古塔区,county,210700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210703,210703,凌河区,county,210700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210711,210711,太和区,county,210700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210726,210726,黑山县,county,210700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31091086722969,Heishanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Heishanxian
place:cn-210727,210727,义县,county,210700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210781,210781,凌海市,county,210700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210782,210782,北镇市,county,210700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210800,210800,营口市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-210802,210802,站前区,county,210800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210803,210803,西市区,county,210800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210804,210804,鲅鱼圈区,county,210800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210811,210811,老边区,county,210800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210881,210881,盖州市,county,210800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B81763156476320,Gaizhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaizhoushi
place:cn-210882,210882,大石桥市,county,210800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210900,210900,阜新市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-210902,210902,海州区,county,210900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-210903,210903,新邱区,county,210900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210904,210904,太平区,county,210900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210905,210905,清河门区,county,210900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66026768477176,Qinghemenqu,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qinghemenqu
place:cn-210911,210911,细河区,county,210900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-210921,210921,阜新蒙古族自治县,county,210900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96105205848287,Fuxinmengguzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fuxinmengguzuzizhixian
place:cn-210922,210922,彰武县,county,210900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B17062051700904,Zhangwuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhangwuxian
place:cn-211000,211000,辽阳市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-211002,211002,白塔区,county,211000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211003,211003,文圣区,county,211000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211004,211004,宏伟区,county,211000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211005,211005,弓长岭区,county,211000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211011,211011,太子河区,county,211000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211021,211021,辽阳县,county,211000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-211081,211081,灯塔市,county,211000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211100,211100,盘锦市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-211102,211102,双台子区,county,211100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211103,211103,兴隆台区,county,211100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211104,211104,大洼区,county,211100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211122,211122,盘山县,county,211100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211200,211200,铁岭市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-211202,211202,银州区,county,211200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-211204,211204,清河区,county,211200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211221,211221,铁岭县,county,211200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78107772959267,Tielingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tielingxian
place:cn-211223,211223,西丰县,county,211200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-211224,211224,昌图县,county,211200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85208147359460,Changtuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changtuxian
place:cn-211281,211281,调兵山市,county,211200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211282,211282,开原市,county,211200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-211300,211300,朝阳市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-211302,211302,双塔区,county,211300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211303,211303,龙城区,county,211300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211321,211321,朝阳县,county,211300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-211322,211322,建平县,county,211300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71649126767097,Jianpingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianpingxian
place:cn-211324,211324,喀喇沁左翼蒙古族自治县,county,211300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211381,211381,北票市,county,211300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1058142592296,Beipiaoshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Beipiaoshi
place:cn-211382,211382,凌源市,county,211300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91412224114193,Lingyuanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lingyuanshi
place:cn-211400,211400,葫芦岛市,prefecture,210000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-211402,211402,连山区,county,211400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211403,211403,龙港区,county,211400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-211404,211404,南票区,county,211400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211421,211421,绥中县,county,211400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9957095169708,Suizhongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Suizhongxian
place:cn-211422,211422,建昌县,county,211400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-211481,211481,兴城市,county,211400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24361279128623,Xingchengshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xingchengshi
place:cn-220000,220000,吉林省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-220100,220100,长春市,prefecture,220000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-220102,220102,南关区,county,220100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220103,220103,宽城区,county,220100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220104,220104,朝阳区,county,220100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-220105,220105,二道区,county,220100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220106,220106,绿园区,county,220100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220112,220112,双阳区,county,220100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220113,220113,九台区,county,220100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220122,220122,农安县,county,220100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-220182,220182,榆树市,county,220100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-220183,220183,德惠市,county,220100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55897880766736,Dehuishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dehuishi
place:cn-220184,220184,公主岭市,county,220100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B16224018213491,Gongzhulingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gongzhulingshi
place:cn-220200,220200,吉林市,prefecture,220000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-220202,220202,昌邑区,county,220200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220203,220203,龙潭区,county,220200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220204,220204,船营区,county,220200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220211,220211,丰满区,county,220200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220221,220221,永吉县,county,220200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74520977937427,Yongjixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongjixian
place:cn-220281,220281,蛟河市,county,220200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220282,220282,桦甸市,county,220200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52479935584445,Huadianshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huadianshi
place:cn-220283,220283,舒兰市,county,220200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1513917841964,Shulanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shulanshi
place:cn-220284,220284,磐石市,county,220200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B76401344363897,Panshishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Panshishi
place:cn-220300,220300,四平市,prefecture,220000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-220302,220302,铁西区,county,220300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-220303,220303,铁东区,county,220300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-220322,220322,梨树县,county,220300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99117401306703,Lishuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lishuxian
place:cn-220323,220323,伊通满族自治县,county,220300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220382,220382,双辽市,county,220300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220400,220400,辽源市,prefecture,220000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-220402,220402,龙山区,county,220400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220403,220403,西安区,county,220400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-220421,220421,东丰县,county,220400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6831419927027,Dongfengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongfengxian
place:cn-220422,220422,东辽县,county,220400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93882795004592,Dongliaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongliaoxian
place:cn-220500,220500,通化市,prefecture,220000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-220502,220502,东昌区,county,220500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220503,220503,二道江区,county,220500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220521,220521,通化县,county,220500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35796401654187,Tonghuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tonghuaxian
place:cn-220523,220523,辉南县,county,220500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29335919456575,Huinanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huinanxian
place:cn-220524,220524,柳河县,county,220500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-220581,220581,梅河口市,county,220500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B46409190043815,Meihekoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Meihekoushi
place:cn-220582,220582,集安市,county,220500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-220600,220600,白山市,prefecture,220000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-220602,220602,浑江区,county,220600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220605,220605,江源区,county,220600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220621,220621,抚松县,county,220600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220622,220622,靖宇县,county,220600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B13668088847896,Jingyuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jingyuxian
place:cn-220623,220623,长白朝鲜族自治县,county,220600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220681,220681,临江市,county,220600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83006271829254,Linjiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linjiangshi
place:cn-220700,220700,松原市,prefecture,220000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-220702,220702,宁江区,county,220700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220721,220721,前郭尔罗斯蒙古族自治县,county,220700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220722,220722,长岭县,county,220700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88540806846361,Changlingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changlingxian
place:cn-220723,220723,乾安县,county,220700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64891090868087,Qiananxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qiananxian
place:cn-220781,220781,扶余市,county,220700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220800,220800,白城市,prefecture,220000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-220802,220802,洮北区,county,220800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-220821,220821,镇赉县,county,220800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2487854423028,Zhenlaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhenlaixian
place:cn-220822,220822,通榆县,county,220800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57121047739450,Tongyuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tongyuxian
place:cn-220881,220881,洮南市,county,220800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70872957460472,Taonanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Taonanshi
place:cn-220882,220882,大安市,county,220800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90715485234278,Daanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Daanshi
place:cn-222400,222400,延边朝鲜族自治州,prefecture,220000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-222401,222401,延吉市,county,222400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8726104203357,Yanjishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yanjishi
place:cn-222402,222402,图们市,county,222400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25327527965287,Tumenshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tumenshi
place:cn-222403,222403,敦化市,county,222400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25791549773250,Dunhuashi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dunhuashi
place:cn-222404,222404,珲春市,county,222400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73984278517457,Huichunshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huichunshi
place:cn-222405,222405,龙井市,county,222400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48723260716788,Longjingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longjingshi
place:cn-222406,222406,和龙市,county,222400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47625566226422,Helongshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Helongshi
place:cn-222424,222424,汪清县,county,222400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83639494585988,Wangqingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wangqingxian
place:cn-222426,222426,安图县,county,222400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B10463544903813,Antuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Antuxian
place:cn-230000,230000,黑龙江省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-230100,230100,哈尔滨市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-230102,230102,道里区,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230103,230103,南岗区,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230104,230104,道外区,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230108,230108,平房区,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230109,230109,松北区,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230110,230110,香坊区,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230111,230111,呼兰区,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230112,230112,阿城区,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230113,230113,双城区,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230123,230123,依兰县,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-230124,230124,方正县,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34740145972758,Fangzhengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fangzhengxian
place:cn-230125,230125,宾县,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-230126,230126,巴彦县,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B81639115930671,Bayanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Bayanxian
place:cn-230127,230127,木兰县,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12607775599586,Mulanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mulanxian
place:cn-230128,230128,通河县,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78824557708439,Tonghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tonghexian
place:cn-230129,230129,延寿县,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38506452507286,Yanshouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yanshouxian
place:cn-230183,230183,尚志市,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55723809295301,Shangzhishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shangzhishi
place:cn-230184,230184,五常市,county,230100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79901110252407,Wuchangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuchangshi
place:cn-230200,230200,齐齐哈尔市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-230202,230202,龙沙区,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230203,230203,建华区,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230204,230204,铁锋区,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230205,230205,昂昂溪区,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230206,230206,富拉尔基区,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230207,230207,碾子山区,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230208,230208,梅里斯达斡尔族区,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230221,230221,龙江县,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B18796033389901,Longjiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longjiangxian
place:cn-230223,230223,依安县,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39795357410298,Yianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yianxian
place:cn-230224,230224,泰来县,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38841312752266,Tailaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tailaixian
place:cn-230225,230225,甘南县,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36912897985697,Gannanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gannanxian
place:cn-230227,230227,富裕县,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-230229,230229,克山县,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24734854734190,Keshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Keshanxian
place:cn-230230,230230,克东县,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B13083116860354,Kedongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kedongxian
place:cn-230231,230231,拜泉县,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93273506517078,Baiquanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baiquanxian
place:cn-230281,230281,讷河市,county,230200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230300,230300,鸡西市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-230302,230302,鸡冠区,county,230300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230303,230303,恒山区,county,230300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-230304,230304,滴道区,county,230300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230305,230305,梨树区,county,230300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230306,230306,城子河区,county,230300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230307,230307,麻山区,county,230300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230321,230321,鸡东县,county,230300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82452317993245,Jidongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jidongxian
place:cn-230381,230381,虎林市,county,230300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230382,230382,密山市,county,230300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B18460482115025,Mishanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mishanshi
place:cn-230400,230400,鹤岗市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-230402,230402,向阳区,county,230400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-230403,230403,工农区,county,230400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230404,230404,南山区,county,230400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-230405,230405,兴安区,county,230400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230406,230406,东山区,county,230400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230407,230407,兴山区,county,230400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230421,230421,萝北县,county,230400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B40864949822732,Luobeixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luobeixian
place:cn-230422,230422,绥滨县,county,230400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6702231403188,Suibinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Suibinxian
place:cn-230500,230500,双鸭山市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-230502,230502,尖山区,county,230500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230503,230503,岭东区,county,230500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230505,230505,四方台区,county,230500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230506,230506,宝山区,county,230500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-230521,230521,集贤县,county,230500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3040275357784,Jixianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jixianxian
place:cn-230522,230522,友谊县,county,230500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B13895466380416,Youyixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Youyixian
place:cn-230523,230523,宝清县,county,230500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31485456896281,Baoqingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baoqingxian
place:cn-230524,230524,饶河县,county,230500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98111849813903,Raohexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Raohexian
place:cn-230600,230600,大庆市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-230602,230602,萨尔图区,county,230600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230603,230603,龙凤区,county,230600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230604,230604,让胡路区,county,230600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230605,230605,红岗区,county,230600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230606,230606,大同区,county,230600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-230621,230621,肇州县,county,230600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12642357286533,Zhaozhouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhaozhouxian
place:cn-230622,230622,肇源县,county,230600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38664096853775,Zhaoyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhaoyuanxian
place:cn-230623,230623,林甸县,county,230600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5319126503522,Lindianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lindianxian
place:cn-230624,230624,杜尔伯特蒙古族自治县,county,230600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90594004282019,Duerbotemengguzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Duerbotemengguzuzizhixian
place:cn-230700,230700,伊春市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-230717,230717,伊美区,county,230700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230718,230718,乌翠区,county,230700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230719,230719,友好区,county,230700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230722,230722,嘉荫县,county,230700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43924849748349,Jiayinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiayinxian
place:cn-230723,230723,汤旺县,county,230700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230724,230724,丰林县,county,230700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230725,230725,大箐山县,county,230700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230726,230726,南岔县,county,230700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230751,230751,金林区,county,230700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230781,230781,铁力市,county,230700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B16735928529362,Tielishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tielishi
place:cn-230800,230800,佳木斯市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-230803,230803,向阳区,county,230800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-230804,230804,前进区,county,230800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230805,230805,东风区,county,230800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230811,230811,郊区,county,230800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-230822,230822,桦南县,county,230800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92338711057644,Huananxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huananxian
place:cn-230826,230826,桦川县,county,230800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B46896052912863,Huachuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huachuanxian
place:cn-230828,230828,汤原县,county,230800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B53456651554763,Tangyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tangyuanxian
place:cn-230881,230881,同江市,county,230800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B44650162727790,Tongjiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tongjiangshi
place:cn-230882,230882,富锦市,county,230800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43493819232637,Fujinshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fujinshi
place:cn-230883,230883,抚远市,county,230800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230900,230900,七台河市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-230902,230902,新兴区,county,230900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230903,230903,桃山区,county,230900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230904,230904,茄子河区,county,230900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-230921,230921,勃利县,county,230900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99243547616333,Bolixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Bolixian
place:cn-231000,231000,牡丹江市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-231002,231002,东安区,county,231000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-231003,231003,阳明区,county,231000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-231004,231004,爱民区,county,231000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-231005,231005,西安区,county,231000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-231025,231025,林口县,county,231000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78133402319416,Linkouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linkouxian
place:cn-231081,231081,绥芬河市,county,231000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48941072089038,Suifenheshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Suifenheshi
place:cn-231083,231083,海林市,county,231000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73485451464780,Hailinshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hailinshi
place:cn-231084,231084,宁安市,county,231000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-231085,231085,穆棱市,county,231000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-231086,231086,东宁市,county,231000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-231100,231100,黑河市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-231102,231102,爱辉区,county,231100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-231123,231123,逊克县,county,231100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41151305836450,Xunkexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xunkexian
place:cn-231124,231124,孙吴县,county,231100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8697011149313,Sunwuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Sunwuxian
place:cn-231181,231181,北安市,county,231100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B7827558981066,Beianshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Beianshi
place:cn-231182,231182,五大连池市,county,231100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84070185165183,Wudalianchishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wudalianchishi
place:cn-231183,231183,嫩江市,county,231100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-231200,231200,绥化市,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-231202,231202,北林区,county,231200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-231221,231221,望奎县,county,231200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94426720359258,Wangkuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wangkuixian
place:cn-231222,231222,兰西县,county,231200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74399116610803,Lanxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lanxixian
place:cn-231223,231223,青冈县,county,231200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20248454602169,Qinggangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qinggangxian
place:cn-231224,231224,庆安县,county,231200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4348228396451,Qinganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qinganxian
place:cn-231225,231225,明水县,county,231200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52896681162372,Mingshuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mingshuixian
place:cn-231226,231226,绥棱县,county,231200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-231281,231281,安达市,county,231200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54331232099508,Andashi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Andashi
place:cn-231282,231282,肇东市,county,231200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B23353314918151,Zhaodongshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhaodongshi
place:cn-231283,231283,海伦市,county,231200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29428979492250,Hailunshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hailunshi
place:cn-232700,232700,大兴安岭地区,prefecture,230000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-232701,232701,漠河市,county,232700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-232721,232721,呼玛县,county,232700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14150721831180,Humaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Humaxian
place:cn-232722,232722,塔河县,county,232700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B26831530446211,Tahexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tahexian
place:cn-310000,310000,上海市,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-310101,310101,黄浦区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；今政区县级去调拼音不唯一，拒绝匹配
place:cn-310104,310104,徐汇区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310105,310105,长宁区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310106,310106,静安区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310107,310107,普陀区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；今政区县级去调拼音不唯一，拒绝匹配
place:cn-310109,310109,虹口区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310110,310110,杨浦区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310112,310112,闵行区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310113,310113,宝山区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；今政区县级去调拼音不唯一，拒绝匹配
place:cn-310114,310114,嘉定区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310115,310115,浦东新区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310116,310116,金山区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310117,310117,松江区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310118,310118,青浦区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310120,310120,奉贤区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-310151,310151,崇明区,county,310000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 310100 → 310000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320000,320000,江苏省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-320100,320100,南京市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-320102,320102,玄武区,county,320100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320104,320104,秦淮区,county,320100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320105,320105,建邺区,county,320100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320106,320106,鼓楼区,county,320100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320111,320111,浦口区,county,320100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320113,320113,栖霞区,county,320100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320114,320114,雨花台区,county,320100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320115,320115,江宁区,county,320100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320116,320116,六合区,county,320100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320117,320117,溧水区,county,320100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320118,320118,高淳区,county,320100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320200,320200,无锡市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-320205,320205,锡山区,county,320200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320206,320206,惠山区,county,320200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320211,320211,滨湖区,county,320200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320213,320213,梁溪区,county,320200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320214,320214,新吴区,county,320200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320281,320281,江阴市,county,320200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36103206667165,Jiangyinshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiangyinshi
place:cn-320282,320282,宜兴市,county,320200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91247151282545,Yixingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yixingshi
place:cn-320300,320300,徐州市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-320302,320302,鼓楼区,county,320300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320303,320303,云龙区,county,320300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320305,320305,贾汪区,county,320300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320311,320311,泉山区,county,320300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320312,320312,铜山区,county,320300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320321,320321,丰县,county,320300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320322,320322,沛县,county,320300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56427962625414,Peixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Peixian
place:cn-320324,320324,睢宁县,county,320300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320381,320381,新沂市,county,320300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320382,320382,邳州市,county,320300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1647578285637,Pizhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pizhoushi
place:cn-320400,320400,常州市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-320402,320402,天宁区,county,320400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320404,320404,钟楼区,county,320400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320411,320411,新北区,county,320400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320412,320412,武进区,county,320400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320413,320413,金坛区,county,320400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320481,320481,溧阳市,county,320400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59245154361238,Liyangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Liyangshi
place:cn-320500,320500,苏州市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-320505,320505,虎丘区,county,320500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320506,320506,吴中区,county,320500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320507,320507,相城区,county,320500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320508,320508,姑苏区,county,320500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320509,320509,吴江区,county,320500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320581,320581,常熟市,county,320500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3344696552320,Changshushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changshushi
place:cn-320582,320582,张家港市,county,320500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B30171028833385,Zhangjiagangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhangjiagangshi
place:cn-320583,320583,昆山市,county,320500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B26184442721162,Kunshanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kunshanshi
place:cn-320585,320585,太仓市,county,320500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320600,320600,南通市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-320612,320612,通州区,county,320600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320613,320613,崇川区,county,320600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320614,320614,海门区,county,320600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320623,320623,如东县,county,320600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B53073904970373,Rudongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Rudongxian
place:cn-320681,320681,启东市,county,320600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24844793518389,Qidongshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qidongshi
place:cn-320682,320682,如皋市,county,320600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71352476597079,Rugaoshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Rugaoshi
place:cn-320685,320685,海安市,county,320600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320700,320700,连云港市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-320703,320703,连云区,county,320700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320706,320706,海州区,county,320700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320707,320707,赣榆区,county,320700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320722,320722,东海县,county,320700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19818628165379,Donghaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Donghaixian
place:cn-320723,320723,灌云县,county,320700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61784384670895,Guanyunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guanyunxian
place:cn-320724,320724,灌南县,county,320700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94043796158502,Guannanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guannanxian
place:cn-320800,320800,淮安市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-320803,320803,淮安区,county,320800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320804,320804,淮阴区,county,320800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320812,320812,清江浦区,county,320800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320813,320813,洪泽区,county,320800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320826,320826,涟水县,county,320800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99609570013934,Lianshuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lianshuixian
place:cn-320830,320830,盱眙县,county,320800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320831,320831,金湖县,county,320800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320900,320900,盐城市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-320902,320902,亭湖区,county,320900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320903,320903,盐都区,county,320900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320904,320904,大丰区,county,320900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-320921,320921,响水县,county,320900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B68125086146269,Xiangshuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiangshuixian
place:cn-320922,320922,滨海县,county,320900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99281854206248,Binhaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Binhaixian
place:cn-320923,320923,阜宁县,county,320900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-320924,320924,射阳县,county,320900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62317461872302,Sheyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Sheyangxian
place:cn-320925,320925,建湖县,county,320900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59999785344373,Jianhuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianhuxian
place:cn-320981,320981,东台市,county,320900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85657114133770,Dongtaishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongtaishi
place:cn-321000,321000,扬州市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-321002,321002,广陵区,county,321000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321003,321003,邗江区,county,321000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-321012,321012,江都区,county,321000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321023,321023,宝应县,county,321000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14656646152928,Baoyingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baoyingxian
place:cn-321081,321081,仪征市,county,321000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5377550731757,Yizhengshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yizhengshi
place:cn-321084,321084,高邮市,county,321000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41138581062594,Gaoyoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaoyoushi
place:cn-321100,321100,镇江市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-321102,321102,京口区,county,321100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321111,321111,润州区,county,321100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321112,321112,丹徒区,county,321100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321181,321181,丹阳市,county,321100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94592901594717,Danyangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Danyangshi
place:cn-321182,321182,扬中市,county,321100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321183,321183,句容市,county,321100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321200,321200,泰州市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-321202,321202,海陵区,county,321200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321203,321203,高港区,county,321200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321204,321204,姜堰区,county,321200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321281,321281,兴化市,county,321200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B58586989106809,Xinghuashi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinghuashi
place:cn-321282,321282,靖江市,county,321200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B7350972527003,Jingjiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jingjiangshi
place:cn-321283,321283,泰兴市,county,321200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321300,321300,宿迁市,prefecture,320000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-321302,321302,宿城区,county,321300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321311,321311,宿豫区,county,321300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-321322,321322,沭阳县,county,321300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94125045231898,Shuyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shuyangxian
place:cn-321323,321323,泗阳县,county,321300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34955312985722,Siyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Siyangxian
place:cn-321324,321324,泗洪县,county,321300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51025607344217,Sihongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Sihongxian
place:cn-330000,330000,浙江省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-330100,330100,杭州市,prefecture,330000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-330102,330102,上城区,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330105,330105,拱墅区,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330106,330106,西湖区,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-330108,330108,滨江区,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330109,330109,萧山区,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330110,330110,余杭区,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330111,330111,富阳区,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330112,330112,临安区,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330113,330113,临平区,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330114,330114,钱塘区,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330122,330122,桐庐县,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78492057192398,Tongluxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tongluxian
place:cn-330127,330127,淳安县,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330182,330182,建德市,county,330100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95109993079714,Jiandeshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiandeshi
place:cn-330200,330200,宁波市,prefecture,330000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-330203,330203,海曙区,county,330200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330205,330205,江北区,county,330200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-330206,330206,北仑区,county,330200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330211,330211,镇海区,county,330200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330212,330212,鄞州区,county,330200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-330213,330213,奉化区,county,330200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330225,330225,象山县,county,330200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B40414648244388,Xiangshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiangshanxian
place:cn-330226,330226,宁海县,county,330200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90975196028640,Ninghaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ninghaixian
place:cn-330281,330281,余姚市,county,330200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75685650180995,Yuyaoshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuyaoshi
place:cn-330282,330282,慈溪市,county,330200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B15154532755577,Cixishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Cixishi
place:cn-330300,330300,温州市,prefecture,330000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-330302,330302,鹿城区,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-330303,330303,龙湾区,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330304,330304,瓯海区,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330305,330305,洞头区,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330324,330324,永嘉县,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12443275471591,Yongjiaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongjiaxian
place:cn-330326,330326,平阳县,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B60568982990722,Pingyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingyangxian
place:cn-330327,330327,苍南县,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330328,330328,文成县,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31753067259114,Wenchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wenchengxian
place:cn-330329,330329,泰顺县,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8657294857468,Taishunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Taishunxian
place:cn-330381,330381,瑞安市,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3879764169207,Ruianshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ruianshi
place:cn-330382,330382,乐清市,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330383,330383,龙港市,county,330300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330400,330400,嘉兴市,prefecture,330000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-330402,330402,南湖区,county,330400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330411,330411,秀洲区,county,330400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330421,330421,嘉善县,county,330400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-330424,330424,海盐县,county,330400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-330481,330481,海宁市,county,330400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57618783853866,Hainingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hainingshi
place:cn-330482,330482,平湖市,county,330400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97964298438185,Pinghushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pinghushi
place:cn-330483,330483,桐乡市,county,330400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3726458161276,Tongxiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tongxiangshi
place:cn-330500,330500,湖州市,prefecture,330000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-330502,330502,吴兴区,county,330500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330503,330503,南浔区,county,330500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330521,330521,德清县,county,330500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-330522,330522,长兴县,county,330500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2433692358799,Changxingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changxingxian
place:cn-330523,330523,安吉县,county,330500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2047862171292,Anjixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anjixian
place:cn-330600,330600,绍兴市,prefecture,330000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-330602,330602,越城区,county,330600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330603,330603,柯桥区,county,330600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330604,330604,上虞区,county,330600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330624,330624,新昌县,county,330600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50974554768856,Xinchangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinchangxian
place:cn-330681,330681,诸暨市,county,330600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B26545854509310,Zhujishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhujishi
place:cn-330683,330683,嵊州市,county,330600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330700,330700,金华市,prefecture,330000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-330702,330702,婺城区,county,330700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330703,330703,金东区,county,330700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330723,330723,武义县,county,330700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-330726,330726,浦江县,county,330700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-330727,330727,磐安县,county,330700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38667129164520,Pananxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pananxian
place:cn-330781,330781,兰溪市,county,330700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41425356149959,Lanxishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lanxishi
place:cn-330782,330782,义乌市,county,330700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71820490263286,Yiwushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yiwushi
place:cn-330783,330783,东阳市,county,330700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47804746725670,Dongyangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongyangshi
place:cn-330784,330784,永康市,county,330700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93478142128701,Yongkangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongkangshi
place:cn-330800,330800,衢州市,prefecture,330000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-330802,330802,柯城区,county,330800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330803,330803,衢江区,county,330800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-330822,330822,常山县,county,330800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B23032274093284,Changshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changshanxian
place:cn-330824,330824,开化县,county,330800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62466362466217,Kaihuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kaihuaxian
place:cn-330825,330825,龙游县,county,330800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50934595514046,Longyouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longyouxian
place:cn-330881,330881,江山市,county,330800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B46630816811728,Jiangshanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiangshanshi
place:cn-330900,330900,舟山市,prefecture,330000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-330902,330902,定海区,county,330900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-330903,330903,普陀区,county,330900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-330921,330921,岱山县,county,330900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91399175623236,Daishanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Daishanxian
place:cn-330922,330922,嵊泗县,county,330900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98852550499473,Shengsixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shengsixian
place:cn-331000,331000,台州市,prefecture,330000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-331002,331002,椒江区,county,331000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-331003,331003,黄岩区,county,331000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-331004,331004,路桥区,county,331000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-331022,331022,三门县,county,331000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37463175613953,Sanmenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Sanmenxian
place:cn-331023,331023,天台县,county,331000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98717202018932,Tiantaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tiantaixian
place:cn-331024,331024,仙居县,county,331000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77187634403002,Xianjuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xianjuxian
place:cn-331081,331081,温岭市,county,331000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62298947029961,Wenlingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wenlingshi
place:cn-331082,331082,临海市,county,331000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-331083,331083,玉环市,county,331000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-331100,331100,丽水市,prefecture,330000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-331102,331102,莲都区,county,331100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-331121,331121,青田县,county,331100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98251292892168,Qingtianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingtianxian
place:cn-331122,331122,缙云县,county,331100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B80322806028087,Jinyunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinyunxian
place:cn-331123,331123,遂昌县,county,331100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-331124,331124,松阳县,county,331100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B89940388970234,Songyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Songyangxian
place:cn-331125,331125,云和县,county,331100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6292026436391,Yunhexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yunhexian
place:cn-331126,331126,庆元县,county,331100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-331127,331127,景宁畲族自治县,county,331100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85592550914884,Jingningshezuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jingningshezuzizhixian
place:cn-331181,331181,龙泉市,county,331100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73340521246225,Longquanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longquanshi
place:cn-340000,340000,安徽省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-340100,340100,合肥市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-340102,340102,瑶海区,county,340100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340103,340103,庐阳区,county,340100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340104,340104,蜀山区,county,340100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340111,340111,包河区,county,340100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340121,340121,长丰县,county,340100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B89175859589967,Changfengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changfengxian
place:cn-340122,340122,肥东县,county,340100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B58903134773136,Feidongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Feidongxian
place:cn-340123,340123,肥西县,county,340100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47297530357355,Feixixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Feixixian
place:cn-340124,340124,庐江县,county,340100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41756501926338,Lujiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lujiangxian
place:cn-340181,340181,巢湖市,county,340100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-340200,340200,芜湖市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-340202,340202,镜湖区,county,340200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340207,340207,鸠江区,county,340200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340209,340209,弋江区,county,340200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340210,340210,湾沚区,county,340200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340212,340212,繁昌区,county,340200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340223,340223,南陵县,county,340200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B7735540978639,Nanlingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanlingxian
place:cn-340281,340281,无为市,county,340200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61353957265606,Wuweishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuweishi
place:cn-340300,340300,蚌埠市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-340302,340302,龙子湖区,county,340300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340303,340303,蚌山区,county,340300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340304,340304,禹会区,county,340300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340311,340311,淮上区,county,340300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340321,340321,怀远县,county,340300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83104882902138,Huaiyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huaiyuanxian
place:cn-340322,340322,五河县,county,340300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B17244930809328,Wuhexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuhexian
place:cn-340323,340323,固镇县,county,340300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79000631743628,Guzhenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guzhenxian
place:cn-340400,340400,淮南市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-340402,340402,大通区,county,340400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-340403,340403,田家庵区,county,340400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340404,340404,谢家集区,county,340400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340405,340405,八公山区,county,340400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340406,340406,潘集区,county,340400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340421,340421,凤台县,county,340400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B11831222400516,Fengtaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fengtaixian
place:cn-340422,340422,寿县,county,340400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21027902515532,Shouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shouxian
place:cn-340500,340500,马鞍山市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-340503,340503,花山区,county,340500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340504,340504,雨山区,county,340500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340506,340506,博望区,county,340500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340521,340521,当涂县,county,340500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29905847665822,Dangtuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dangtuxian
place:cn-340522,340522,含山县,county,340500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B76570182530435,Hanshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hanshanxian
place:cn-340523,340523,和县,county,340500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73453477463881,Hexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hexian
place:cn-340600,340600,淮北市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-340602,340602,杜集区,county,340600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340603,340603,相山区,county,340600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-340604,340604,烈山区,county,340600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340621,340621,濉溪县,county,340600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-340700,340700,铜陵市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-340705,340705,铜官区,county,340700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340706,340706,义安区,county,340700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340711,340711,郊区,county,340700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-340722,340722,枞阳县,county,340700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B42898496791559,Zongyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zongyangxian
place:cn-340800,340800,安庆市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-340802,340802,迎江区,county,340800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340803,340803,大观区,county,340800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340811,340811,宜秀区,county,340800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340822,340822,怀宁县,county,340800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61181961088318,Huainingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huainingxian
place:cn-340825,340825,太湖县,county,340800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55448399697332,Taihuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Taihuxian
place:cn-340826,340826,宿松县,county,340800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B10535495030528,Susongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Susongxian
place:cn-340827,340827,望江县,county,340800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45581719395514,Wangjiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wangjiangxian
place:cn-340828,340828,岳西县,county,340800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-340881,340881,桐城市,county,340800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-340882,340882,潜山市,county,340800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341000,341000,黄山市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-341002,341002,屯溪区,county,341000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341003,341003,黄山区,county,341000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341004,341004,徽州区,county,341000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341021,341021,歙县,county,341000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-341022,341022,休宁县,county,341000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31757639036873,Xiuningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiuningxian
place:cn-341023,341023,黟县,county,341000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-341024,341024,祁门县,county,341000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85976102347819,Qimenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qimenxian
place:cn-341100,341100,滁州市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-341102,341102,琅琊区,county,341100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341103,341103,南谯区,county,341100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341122,341122,来安县,county,341100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61165424028511,Laianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Laianxian
place:cn-341124,341124,全椒县,county,341100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25648013684247,Quanjiaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Quanjiaoxian
place:cn-341125,341125,定远县,county,341100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B23676912924817,Dingyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dingyuanxian
place:cn-341126,341126,凤阳县,county,341100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8841096687907,Fengyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fengyangxian
place:cn-341181,341181,天长市,county,341100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B42323417187142,Tianchangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tianchangshi
place:cn-341182,341182,明光市,county,341100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341200,341200,阜阳市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-341202,341202,颍州区,county,341200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341203,341203,颍东区,county,341200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341204,341204,颍泉区,county,341200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341221,341221,临泉县,county,341200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77603849956232,Linquanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linquanxian
place:cn-341222,341222,太和县,county,341200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-341225,341225,阜南县,county,341200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47611284562797,Funanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Funanxian
place:cn-341226,341226,颍上县,county,341200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56434829262827,Yingshangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yingshangxian
place:cn-341282,341282,界首市,county,341200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95241901152258,Jieshoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jieshoushi
place:cn-341300,341300,宿州市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-341302,341302,埇桥区,county,341300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341321,341321,砀山县,county,341300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62859148681973,Dangshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dangshanxian
place:cn-341322,341322,萧县,county,341300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93933840848962,Xiaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiaoxian
place:cn-341323,341323,灵璧县,county,341300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25767544969831,Lingbixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lingbixian
place:cn-341324,341324,泗县,county,341300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341500,341500,六安市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-341502,341502,金安区,county,341500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-341503,341503,裕安区,county,341500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341504,341504,叶集区,county,341500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341522,341522,霍邱县,county,341500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59963011340599,Huoqiuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huoqiuxian
place:cn-341523,341523,舒城县,county,341500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B40039310856406,Shuchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shuchengxian
place:cn-341524,341524,金寨县,county,341500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341525,341525,霍山县,county,341500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B11677783822616,Huoshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huoshanxian
place:cn-341600,341600,亳州市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-341602,341602,谯城区,county,341600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341621,341621,涡阳县,county,341600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88630649694026,Woyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Woyangxian
place:cn-341622,341622,蒙城县,county,341600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66267690510959,Mengchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mengchengxian
place:cn-341623,341623,利辛县,county,341600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341700,341700,池州市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-341702,341702,贵池区,county,341700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341721,341721,东至县,county,341700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3826775936083,Dongzhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongzhixian
place:cn-341722,341722,石台县,county,341700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31377284290570,Shitaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shitaixian
place:cn-341723,341723,青阳县,county,341700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-341800,341800,宣城市,prefecture,340000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-341802,341802,宣州区,county,341800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-341821,341821,郎溪县,county,341800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55570185736143,Langxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Langxixian
place:cn-341823,341823,泾县,county,341800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-341824,341824,绩溪县,county,341800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B16097591965971,Jixixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jixixian
place:cn-341825,341825,旌德县,county,341800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56023235126255,Jingdexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jingdexian
place:cn-341881,341881,宁国市,county,341800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37962942142742,Ningguoshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ningguoshi
place:cn-341882,341882,广德市,county,341800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350000,350000,福建省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-350100,350100,福州市,prefecture,350000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-350102,350102,鼓楼区,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-350103,350103,台江区,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350104,350104,仓山区,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350105,350105,马尾区,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350111,350111,晋安区,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-350112,350112,长乐区,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350121,350121,闽侯县,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B13001476141541,Minhouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Minhouxian
place:cn-350122,350122,连江县,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-350123,350123,罗源县,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88564558630562,Luoyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luoyuanxian
place:cn-350124,350124,闽清县,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92675490846952,Minqingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Minqingxian
place:cn-350125,350125,永泰县,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37857453943231,Yongtaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongtaixian
place:cn-350128,350128,平潭县,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B53025585862768,Pingtanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingtanxian
place:cn-350181,350181,福清市,county,350100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47214038820512,Fuqingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fuqingshi
place:cn-350200,350200,厦门市,prefecture,350000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-350203,350203,思明区,county,350200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350205,350205,海沧区,county,350200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350206,350206,湖里区,county,350200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350211,350211,集美区,county,350200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350212,350212,同安区,county,350200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350213,350213,翔安区,county,350200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350300,350300,莆田市,prefecture,350000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-350302,350302,城厢区,county,350300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350303,350303,涵江区,county,350300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-350304,350304,荔城区,county,350300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-350305,350305,秀屿区,county,350300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350322,350322,仙游县,county,350300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59261423659404,Xianyouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xianyouxian
place:cn-350400,350400,三明市,prefecture,350000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-350404,350404,三元区,county,350400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350405,350405,沙县区,county,350400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350421,350421,明溪县,county,350400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B28845515446882,Mingxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mingxixian
place:cn-350423,350423,清流县,county,350400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2889394580219,Qingliuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingliuxian
place:cn-350424,350424,宁化县,county,350400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1598816020910,Ninghuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ninghuaxian
place:cn-350425,350425,大田县,county,350400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14815638988431,Datianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Datianxian
place:cn-350426,350426,尤溪县,county,350400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34420574294401,Youxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Youxixian
place:cn-350428,350428,将乐县,county,350400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59209488526743,Jianglexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianglexian
place:cn-350429,350429,泰宁县,county,350400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B63421671919236,Tainingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tainingxian
place:cn-350430,350430,建宁县,county,350400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35197276805075,Jianningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianningxian
place:cn-350481,350481,永安市,county,350400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91401282439532,Yonganshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yonganshi
place:cn-350500,350500,泉州市,prefecture,350000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-350502,350502,鲤城区,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-350503,350503,丰泽区,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350504,350504,洛江区,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-350505,350505,泉港区,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350521,350521,惠安县,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90429058486395,Huianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huianxian
place:cn-350524,350524,安溪县,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-350525,350525,永春县,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B46208020456835,Yongchunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongchunxian
place:cn-350526,350526,德化县,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52033797991024,Dehuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dehuaxian
place:cn-350527,350527,金门县,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B81539652141986,Jinmenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinmenxian
place:cn-350581,350581,石狮市,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1065790622928,Shishishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shishishi
place:cn-350582,350582,晋江市,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99819709984445,Jinjiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinjiangshi
place:cn-350583,350583,南安市,county,350500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50034294804845,Nananshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nananshi
place:cn-350600,350600,漳州市,prefecture,350000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-350602,350602,芗城区,county,350600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-350603,350603,龙文区,county,350600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350604,350604,龙海区,county,350600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350605,350605,长泰区,county,350600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350622,350622,云霄县,county,350600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99125708243995,Yunxiaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yunxiaoxian
place:cn-350623,350623,漳浦县,county,350600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70258266780305,Zhangpuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhangpuxian
place:cn-350624,350624,诏安县,county,350600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52554899928467,Zhaoanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhaoanxian
place:cn-350626,350626,东山县,county,350600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35175722210772,Dongshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongshanxian
place:cn-350627,350627,南靖县,county,350600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98893708532288,Nanjingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanjingxian
place:cn-350628,350628,平和县,county,350600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6984922207713,Pinghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pinghexian
place:cn-350629,350629,华安县,county,350600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8296297044700,Huaanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huaanxian
place:cn-350700,350700,南平市,prefecture,350000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-350702,350702,延平区,county,350700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350703,350703,建阳区,county,350700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350721,350721,顺昌县,county,350700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350722,350722,浦城县,county,350700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-350723,350723,光泽县,county,350700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B26008312470627,Guangzexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guangzexian
place:cn-350724,350724,松溪县,county,350700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B60797773490242,Songxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Songxixian
place:cn-350725,350725,政和县,county,350700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54799230122335,Zhenghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhenghexian
place:cn-350781,350781,邵武市,county,350700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350782,350782,武夷山市,county,350700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39002428158328,Wuyishanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuyishanshi
place:cn-350783,350783,建瓯市,county,350700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350800,350800,龙岩市,prefecture,350000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-350802,350802,新罗区,county,350800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350803,350803,永定区,county,350800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-350821,350821,长汀县,county,350800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350823,350823,上杭县,county,350800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94225890778741,Shanghangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shanghangxian
place:cn-350824,350824,武平县,county,350800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79983094228846,Wupingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wupingxian
place:cn-350825,350825,连城县,county,350800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52186187686392,Lianchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lianchengxian
place:cn-350881,350881,漳平市,county,350800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350900,350900,宁德市,prefecture,350000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-350902,350902,蕉城区,county,350900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350921,350921,霞浦县,county,350900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B44248179758570,Xiapuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiapuxian
place:cn-350922,350922,古田县,county,350900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B11168745431905,Gutianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gutianxian
place:cn-350923,350923,屏南县,county,350900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-350924,350924,寿宁县,county,350900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34982159967792,Shouningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shouningxian
place:cn-350925,350925,周宁县,county,350900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B72762706296361,Zhouningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhouningxian
place:cn-350926,350926,柘荣县,county,350900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-350981,350981,福安市,county,350900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96160830946824,Fuanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fuanshi
place:cn-350982,350982,福鼎市,county,350900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54078553013960,Fudingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fudingshi
place:cn-360000,360000,江西省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-360100,360100,南昌市,prefecture,360000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-360102,360102,东湖区,county,360100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360103,360103,西湖区,county,360100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-360104,360104,青云谱区,county,360100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360111,360111,青山湖区,county,360100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360112,360112,新建区,county,360100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360113,360113,红谷滩区,county,360100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360121,360121,南昌县,county,360100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B69618555412569,Nanchangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanchangxian
place:cn-360123,360123,安义县,county,360100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59616994343756,Anyixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anyixian
place:cn-360124,360124,进贤县,county,360100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B81051002573718,Jinxianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinxianxian
place:cn-360200,360200,景德镇市,prefecture,360000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-360202,360202,昌江区,county,360200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360203,360203,珠山区,county,360200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360222,360222,浮梁县,county,360200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360281,360281,乐平市,county,360200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50191422864704,Lepingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lepingshi
place:cn-360300,360300,萍乡市,prefecture,360000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-360302,360302,安源区,county,360300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360313,360313,湘东区,county,360300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360321,360321,莲花县,county,360300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-360322,360322,上栗县,county,360300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360323,360323,芦溪县,county,360300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-360400,360400,九江市,prefecture,360000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-360402,360402,濂溪区,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360403,360403,浔阳区,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360404,360404,柴桑区,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360423,360423,武宁县,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64087191598728,Wuningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuningxian
place:cn-360424,360424,修水县,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B10675763964956,Xiushuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiushuixian
place:cn-360425,360425,永修县,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24333220567136,Yongxiuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongxiuxian
place:cn-360426,360426,德安县,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39422876200918,Deanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Deanxian
place:cn-360428,360428,都昌县,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360429,360429,湖口县,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94641558554685,Hukouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hukouxian
place:cn-360430,360430,彭泽县,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45958961660036,Pengzexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pengzexian
place:cn-360481,360481,瑞昌市,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B87718878820627,Ruichangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ruichangshi
place:cn-360482,360482,共青城市,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360483,360483,庐山市,county,360400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360500,360500,新余市,prefecture,360000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-360502,360502,渝水区,county,360500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360521,360521,分宜县,county,360500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B7651699454151,Fenyixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fenyixian
place:cn-360600,360600,鹰潭市,prefecture,360000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-360602,360602,月湖区,county,360600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360603,360603,余江区,county,360600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360681,360681,贵溪市,county,360600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360700,360700,赣州市,prefecture,360000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-360702,360702,章贡区,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360703,360703,南康区,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360704,360704,赣县区,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360722,360722,信丰县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-360723,360723,大余县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B18650308284914,Dayuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dayuxian
place:cn-360724,360724,上犹县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41394272458329,Shangyouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shangyouxian
place:cn-360725,360725,崇义县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43722651535129,Chongyixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chongyixian
place:cn-360726,360726,安远县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37578058694758,Anyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anyuanxian
place:cn-360728,360728,定南县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90289163541326,Dingnanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dingnanxian
place:cn-360729,360729,全南县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41473005819241,Quannanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Quannanxian
place:cn-360730,360730,宁都县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360731,360731,于都县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360732,360732,兴国县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91186135419268,Xingguoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xingguoxian
place:cn-360733,360733,会昌县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61532431382022,Huichangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huichangxian
place:cn-360734,360734,寻乌县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78810548183227,Xunwuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xunwuxian
place:cn-360735,360735,石城县,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B81617624799306,Shichengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shichengxian
place:cn-360781,360781,瑞金市,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66961239610954,Ruijinshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ruijinshi
place:cn-360783,360783,龙南市,county,360700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360800,360800,吉安市,prefecture,360000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-360802,360802,吉州区,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-360803,360803,青原区,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-360821,360821,吉安县,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360822,360822,吉水县,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70748117167042,Jishuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jishuixian
place:cn-360823,360823,峡江县,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B44589121739824,Xiajiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiajiangxian
place:cn-360824,360824,新干县,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-360825,360825,永丰县,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43446340592902,Yongfengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongfengxian
place:cn-360826,360826,泰和县,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-360827,360827,遂川县,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37858104001226,Suichuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Suichuanxian
place:cn-360828,360828,万安县,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74776996629025,Wananxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wananxian
place:cn-360829,360829,安福县,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97427850556586,Anfuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anfuxian
place:cn-360830,360830,永新县,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19884249263384,Yongxinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongxinxian
place:cn-360881,360881,井冈山市,county,360800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25666677203158,Jinggangshanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinggangshanshi
place:cn-360900,360900,宜春市,prefecture,360000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-360902,360902,袁州区,county,360900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-360921,360921,奉新县,county,360900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B63877453406832,Fengxinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fengxinxian
place:cn-360922,360922,万载县,county,360900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B23091947477547,Wanzaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wanzaixian
place:cn-360923,360923,上高县,county,360900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-360924,360924,宜丰县,county,360900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-360925,360925,靖安县,county,360900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88707811573248,Jinganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinganxian
place:cn-360926,360926,铜鼓县,county,360900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B58489467965072,Tongguxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tongguxian
place:cn-360981,360981,丰城市,county,360900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-360982,360982,樟树市,county,360900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34450056986470,Zhangshushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhangshushi
place:cn-360983,360983,高安市,county,360900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66433667475820,Gaoanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaoanshi
place:cn-361000,361000,抚州市,prefecture,360000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-361002,361002,临川区,county,361000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-361003,361003,东乡区,county,361000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-361021,361021,南城县,county,361000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B81133861819543,Nanchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanchengxian
place:cn-361022,361022,黎川县,county,361000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B15928071016890,Lichuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lichuanxian
place:cn-361023,361023,南丰县,county,361000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38392968045125,Nanfengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanfengxian
place:cn-361024,361024,崇仁县,county,361000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B15586652060579,Chongrenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chongrenxian
place:cn-361025,361025,乐安县,county,361000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B23042571236095,Leanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Leanxian
place:cn-361026,361026,宜黄县,county,361000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39849449809026,Yihuangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yihuangxian
place:cn-361027,361027,金溪县,county,361000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79100708815365,Jinxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinxixian
place:cn-361028,361028,资溪县,county,361000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61603419379796,Zixixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zixixian
place:cn-361030,361030,广昌县,county,361000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24106672686887,Guangchangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guangchangxian
place:cn-361100,361100,上饶市,prefecture,360000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-361102,361102,信州区,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-361103,361103,广丰区,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-361104,361104,广信区,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-361123,361123,玉山县,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31573882035564,Yushanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yushanxian
place:cn-361124,361124,铅山县,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-361125,361125,横峰县,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B67769801833376,Hengfengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hengfengxian
place:cn-361126,361126,弋阳县,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-361127,361127,余干县,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25101176936396,Yuganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuganxian
place:cn-361128,361128,鄱阳县,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-361129,361129,万年县,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B23708909449715,Wannianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wannianxian
place:cn-361130,361130,婺源县,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-361181,361181,德兴市,county,361100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90238227594233,Dexingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dexingshi
place:cn-370000,370000,山东省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-370100,370100,济南市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-370102,370102,历下区,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370103,370103,市中区,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-370104,370104,槐荫区,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-370105,370105,天桥区,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370112,370112,历城区,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-370113,370113,长清区,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370114,370114,章丘区,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370115,370115,济阳区,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-370116,370116,莱芜区,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370117,370117,钢城区,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370124,370124,平阴县,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43935412530745,Pingyinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingyinxian
place:cn-370126,370126,商河县,county,370100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B49525483016846,Shanghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shanghexian
place:cn-370200,370200,青岛市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-370202,370202,市南区,county,370200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370203,370203,市北区,county,370200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370211,370211,黄岛区,county,370200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370212,370212,崂山区,county,370200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370213,370213,李沧区,county,370200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370214,370214,城阳区,county,370200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370215,370215,即墨区,county,370200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370281,370281,胶州市,county,370200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B18968160632662,Jiaozhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiaozhoushi
place:cn-370283,370283,平度市,county,370200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8795599021471,Pingdushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingdushi
place:cn-370285,370285,莱西市,county,370200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1364012400924,Laixishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Laixishi
place:cn-370300,370300,淄博市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-370302,370302,淄川区,county,370300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370303,370303,张店区,county,370300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370304,370304,博山区,county,370300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370305,370305,临淄区,county,370300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370306,370306,周村区,county,370300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370321,370321,桓台县,county,370300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370322,370322,高青县,county,370300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90661382406168,Gaoqingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaoqingxian
place:cn-370323,370323,沂源县,county,370300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43390854487846,Yiyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yiyuanxian
place:cn-370400,370400,枣庄市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-370402,370402,市中区,county,370400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-370403,370403,薛城区,county,370400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370404,370404,峄城区,county,370400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-370405,370405,台儿庄区,county,370400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370406,370406,山亭区,county,370400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370481,370481,滕州市,county,370400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61994504860165,Tengzhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tengzhoushi
place:cn-370500,370500,东营市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-370502,370502,东营区,county,370500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370503,370503,河口区,county,370500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370505,370505,垦利区,county,370500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370522,370522,利津县,county,370500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71120154646141,Lijinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lijinxian
place:cn-370523,370523,广饶县,county,370500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84131046176015,Guangraoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guangraoxian
place:cn-370600,370600,烟台市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-370602,370602,芝罘区,county,370600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370611,370611,福山区,county,370600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370612,370612,牟平区,county,370600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370613,370613,莱山区,county,370600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370614,370614,蓬莱区,county,370600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370681,370681,龙口市,county,370600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B67438977719884,Longkoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longkoushi
place:cn-370682,370682,莱阳市,county,370600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B81072603241187,Laiyangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Laiyangshi
place:cn-370683,370683,莱州市,county,370600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B10208475755367,Laizhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Laizhoushi
place:cn-370685,370685,招远市,county,370600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54632216874023,Zhaoyuanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhaoyuanshi
place:cn-370686,370686,栖霞市,county,370600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99355884213700,Qixiashi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qixiashi
place:cn-370687,370687,海阳市,county,370600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370700,370700,潍坊市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-370702,370702,潍城区,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-370703,370703,寒亭区,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370704,370704,坊子区,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370705,370705,奎文区,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370724,370724,临朐县,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370725,370725,昌乐县,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83167737560066,Changlexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changlexian
place:cn-370781,370781,青州市,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B30734228092100,Qingzhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingzhoushi
place:cn-370782,370782,诸城市,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54162792876952,Zhuchengshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhuchengshi
place:cn-370783,370783,寿光市,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73358438455895,Shouguangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shouguangshi
place:cn-370784,370784,安丘市,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97535760935977,Anqiushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anqiushi
place:cn-370785,370785,高密市,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83100874373445,Gaomishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaomishi
place:cn-370786,370786,昌邑市,county,370700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1426474864351,Changyishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changyishi
place:cn-370800,370800,济宁市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-370811,370811,任城区,county,370800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370812,370812,兖州区,county,370800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370826,370826,微山县,county,370800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62496834928509,Weishanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Weishanxian
place:cn-370827,370827,鱼台县,county,370800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20193660709957,Yutaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yutaixian
place:cn-370828,370828,金乡县,county,370800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19166416265469,Jinxiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinxiangxian
place:cn-370829,370829,嘉祥县,county,370800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B33911143583251,Jiaxiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiaxiangxian
place:cn-370830,370830,汶上县,county,370800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34803324927086,Wenshangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wenshangxian
place:cn-370831,370831,泗水县,county,370800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19533355862824,Sishuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Sishuixian
place:cn-370832,370832,梁山县,county,370800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24042887765568,Liangshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Liangshanxian
place:cn-370881,370881,曲阜市,county,370800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24669990674383,Qufushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qufushi
place:cn-370883,370883,邹城市,county,370800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370900,370900,泰安市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-370902,370902,泰山区,county,370900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370911,370911,岱岳区,county,370900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-370921,370921,宁阳县,county,370900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50867388179464,Ningyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ningyangxian
place:cn-370923,370923,东平县,county,370900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B26261144110092,Dongpingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongpingxian
place:cn-370982,370982,新泰市,county,370900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29761342187520,Xintaishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xintaishi
place:cn-370983,370983,肥城市,county,370900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371000,371000,威海市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-371002,371002,环翠区,county,371000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371003,371003,文登区,county,371000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371082,371082,荣成市,county,371000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B33561936369452,Rongchengshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Rongchengshi
place:cn-371083,371083,乳山市,county,371000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97124400303792,Rushanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Rushanshi
place:cn-371100,371100,日照市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-371102,371102,东港区,county,371100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371103,371103,岚山区,county,371100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-371121,371121,五莲县,county,371100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34459657062621,Wulianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wulianxian
place:cn-371122,371122,莒县,county,371100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50094796791007,Juxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Juxian
place:cn-371300,371300,临沂市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-371302,371302,兰山区,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-371311,371311,罗庄区,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371312,371312,河东区,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-371321,371321,沂南县,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4692792810033,Yinanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yinanxian
place:cn-371322,371322,郯城县,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B87913405117604,Tanchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tanchengxian
place:cn-371323,371323,沂水县,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95240086472657,Yishuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yishuixian
place:cn-371324,371324,兰陵县,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371325,371325,费县,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20120152097084,Feixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Feixian
place:cn-371326,371326,平邑县,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95440277175473,Pingyixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingyixian
place:cn-371327,371327,莒南县,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41312334217118,Junanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Junanxian
place:cn-371328,371328,蒙阴县,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77679479199341,Mengyinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mengyinxian
place:cn-371329,371329,临沭县,county,371300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3689978228404,Linshuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linshuxian
place:cn-371400,371400,德州市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-371402,371402,德城区,county,371400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371403,371403,陵城区,county,371400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371422,371422,宁津县,county,371400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-371423,371423,庆云县,county,371400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4143425265533,Qingyunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingyunxian
place:cn-371424,371424,临邑县,county,371400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-371425,371425,齐河县,county,371400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95494794157710,Qihexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qihexian
place:cn-371426,371426,平原县,county,371400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-371427,371427,夏津县,county,371400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86517244462494,Xiajinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiajinxian
place:cn-371428,371428,武城县,county,371400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99732539673783,Wuchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuchengxian
place:cn-371481,371481,乐陵市,county,371400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371482,371482,禹城市,county,371400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371500,371500,聊城市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-371502,371502,东昌府区,county,371500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371503,371503,茌平区,county,371500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371521,371521,阳谷县,county,371500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B44498698997305,Yangguxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yangguxian
place:cn-371522,371522,莘县,county,371500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371524,371524,东阿县,county,371500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371525,371525,冠县,county,371500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-371526,371526,高唐县,county,371500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371581,371581,临清市,county,371500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B33924966041101,Linqingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linqingshi
place:cn-371600,371600,滨州市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-371602,371602,滨城区,county,371600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371603,371603,沾化区,county,371600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371621,371621,惠民县,county,371600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B26908210835070,Huiminxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huiminxian
place:cn-371622,371622,阳信县,county,371600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-371623,371623,无棣县,county,371600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371625,371625,博兴县,county,371600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56050378995261,Boxingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Boxingxian
place:cn-371681,371681,邹平市,county,371600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371700,371700,菏泽市,prefecture,370000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-371702,371702,牡丹区,county,371700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371703,371703,定陶区,county,371700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371721,371721,曹县,county,371700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B27372587859268,Caoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Caoxian
place:cn-371722,371722,单县,county,371700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36689757932023,Danxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Danxian
place:cn-371723,371723,成武县,county,371700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37549313533883,Chengwuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chengwuxian
place:cn-371724,371724,巨野县,county,371700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57791780751485,Juyexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Juyexian
place:cn-371725,371725,郓城县,county,371700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-371726,371726,鄄城县,county,371700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-371728,371728,东明县,county,371700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55229175832107,Dongmingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongmingxian
place:cn-410000,410000,河南省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-410100,410100,郑州市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-410102,410102,中原区,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410103,410103,二七区,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410104,410104,管城回族区,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410105,410105,金水区,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410106,410106,上街区,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410108,410108,惠济区,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410122,410122,中牟县,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410181,410181,巩义市,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410182,410182,荥阳市,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410183,410183,新密市,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410184,410184,新郑市,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410185,410185,登封市,county,410100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410200,410200,开封市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-410202,410202,龙亭区,county,410200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410203,410203,顺河回族区,county,410200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410204,410204,鼓楼区,county,410200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410205,410205,禹王台区,county,410200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410212,410212,祥符区,county,410200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410221,410221,杞县,county,410200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410222,410222,通许县,county,410200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410223,410223,尉氏县,county,410200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5674127157826,Weishixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Weishixian
place:cn-410225,410225,兰考县,county,410200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8527290020627,Lankaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lankaoxian
place:cn-410300,410300,洛阳市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-410302,410302,老城区,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410303,410303,西工区,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410304,410304,瀍河回族区,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410305,410305,涧西区,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410307,410307,偃师区,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410308,410308,孟津区,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410311,410311,洛龙区,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410323,410323,新安县,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B32222846476141,Xinanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinanxian
place:cn-410324,410324,栾川县,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2055839745215,Luanchuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luanchuanxian
place:cn-410325,410325,嵩县,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93154995028726,Songxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Songxian
place:cn-410326,410326,汝阳县,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410327,410327,宜阳县,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410328,410328,洛宁县,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24021264016342,Luoningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luoningxian
place:cn-410329,410329,伊川县,county,410300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410400,410400,平顶山市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-410402,410402,新华区,county,410400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410403,410403,卫东区,county,410400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410404,410404,石龙区,county,410400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410411,410411,湛河区,county,410400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410421,410421,宝丰县,county,410400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B60708257219667,Baofengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baofengxian
place:cn-410422,410422,叶县,county,410400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B7797076027602,Yexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yexian
place:cn-410423,410423,鲁山县,county,410400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410425,410425,郏县,county,410400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410481,410481,舞钢市,county,410400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410482,410482,汝州市,county,410400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B27274819149693,Ruzhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ruzhoushi
place:cn-410500,410500,安阳市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-410502,410502,文峰区,county,410500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410503,410503,北关区,county,410500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410505,410505,殷都区,county,410500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410506,410506,龙安区,county,410500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410522,410522,安阳县,county,410500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-410523,410523,汤阴县,county,410500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61014639645675,Tangyinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tangyinxian
place:cn-410526,410526,滑县,county,410500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-410527,410527,内黄县,county,410500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47245604901224,Neihuangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Neihuangxian
place:cn-410581,410581,林州市,county,410500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410600,410600,鹤壁市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-410602,410602,鹤山区,county,410600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410603,410603,山城区,county,410600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410611,410611,淇滨区,county,410600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410621,410621,浚县,county,410600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1061618089075,Junxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Junxian
place:cn-410622,410622,淇县,county,410600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410700,410700,新乡市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-410702,410702,红旗区,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410703,410703,卫滨区,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410704,410704,凤泉区,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410711,410711,牧野区,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410721,410721,新乡县,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14553820792876,Xinxiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinxiangxian
place:cn-410724,410724,获嘉县,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B49061327554624,Huojiaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huojiaxian
place:cn-410725,410725,原阳县,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410726,410726,延津县,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410727,410727,封丘县,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94560918292835,Fengqiuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fengqiuxian
place:cn-410781,410781,卫辉市,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41151461072680,Weihuishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Weihuishi
place:cn-410782,410782,辉县市,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50524833382886,Huixianshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huixianshi
place:cn-410783,410783,长垣市,county,410700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410800,410800,焦作市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-410802,410802,解放区,county,410800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410803,410803,中站区,county,410800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410804,410804,马村区,county,410800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410811,410811,山阳区,county,410800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410821,410821,修武县,county,410800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B18412643750307,Xiuwuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiuwuxian
place:cn-410822,410822,博爱县,county,410800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19936192796712,Boaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Boaixian
place:cn-410823,410823,武陟县,county,410800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410825,410825,温县,county,410800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-410882,410882,沁阳市,county,410800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410883,410883,孟州市,county,410800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410900,410900,濮阳市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-410902,410902,华龙区,county,410900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-410922,410922,清丰县,county,410900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56282348268720,Qingfengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingfengxian
place:cn-410923,410923,南乐县,county,410900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B81916485203474,Nanlexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanlexian
place:cn-410926,410926,范县,county,410900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65261927384665,Fanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fanxian
place:cn-410927,410927,台前县,county,410900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97099342637573,Taiqianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Taiqianxian
place:cn-410928,410928,濮阳县,county,410900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95987945429206,Puyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Puyangxian
place:cn-411000,411000,许昌市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-411002,411002,魏都区,county,411000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411003,411003,建安区,county,411000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411024,411024,鄢陵县,county,411000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-411025,411025,襄城县,county,411000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-411081,411081,禹州市,county,411000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B63987790069029,Yuzhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuzhoushi
place:cn-411082,411082,长葛市,county,411000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88170553797239,Changgeshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changgeshi
place:cn-411100,411100,漯河市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-411102,411102,源汇区,county,411100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411103,411103,郾城区,county,411100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411104,411104,召陵区,county,411100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411121,411121,舞阳县,county,411100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411122,411122,临颍县,county,411100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20387326412440,Linyingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linyingxian
place:cn-411200,411200,三门峡市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-411202,411202,湖滨区,county,411200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411203,411203,陕州区,county,411200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411221,411221,渑池县,county,411200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B42949182938993,Mianchixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mianchixian
place:cn-411224,411224,卢氏县,county,411200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37842112492131,Lushixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lushixian
place:cn-411281,411281,义马市,county,411200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B80933238140606,Yimashi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yimashi
place:cn-411282,411282,灵宝市,county,411200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B10682420809377,Lingbaoshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lingbaoshi
place:cn-411300,411300,南阳市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-411302,411302,宛城区,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411303,411303,卧龙区,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411321,411321,南召县,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B26785965294195,Nanzhaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanzhaoxian
place:cn-411322,411322,方城县,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90337071234971,Fangchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fangchengxian
place:cn-411323,411323,西峡县,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B89400607939331,Xixiaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xixiaxian
place:cn-411324,411324,镇平县,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-411325,411325,内乡县,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83360899164629,Neixiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Neixiangxian
place:cn-411326,411326,淅川县,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78786901873079,Xichuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xichuanxian
place:cn-411327,411327,社旗县,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35414726377112,Sheqixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Sheqixian
place:cn-411328,411328,唐河县,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B32324091961089,Tanghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tanghexian
place:cn-411329,411329,新野县,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47307455232994,Xinyexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinyexian
place:cn-411330,411330,桐柏县,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411381,411381,邓州市,county,411300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92861934763247,Dengzhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dengzhoushi
place:cn-411400,411400,商丘市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-411402,411402,梁园区,county,411400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411403,411403,睢阳区,county,411400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411421,411421,民权县,county,411400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B72971629177091,Minquanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Minquanxian
place:cn-411422,411422,睢县,county,411400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-411423,411423,宁陵县,county,411400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84464275078917,Ninglingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ninglingxian
place:cn-411424,411424,柘城县,county,411400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411425,411425,虞城县,county,411400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-411426,411426,夏邑县,county,411400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B89895303460623,Xiayixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiayixian
place:cn-411481,411481,永城市,county,411400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411500,411500,信阳市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-411502,411502,浉河区,county,411500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411503,411503,平桥区,county,411500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411521,411521,罗山县,county,411500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77997232386177,Luoshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luoshanxian
place:cn-411522,411522,光山县,county,411500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B46601481369620,Guangshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guangshanxian
place:cn-411523,411523,新县,county,411500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-411524,411524,商城县,county,411500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57977089110027,Shangchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shangchengxian
place:cn-411525,411525,固始县,county,411500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12316325556277,Gushixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gushixian
place:cn-411526,411526,潢川县,county,411500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90910208115389,Huangchuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huangchuanxian
place:cn-411527,411527,淮滨县,county,411500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54478662483461,Huaibinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huaibinxian
place:cn-411528,411528,息县,county,411500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-411600,411600,周口市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-411602,411602,川汇区,county,411600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411603,411603,淮阳区,county,411600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411621,411621,扶沟县,county,411600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B30839777764393,Fugouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fugouxian
place:cn-411622,411622,西华县,county,411600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B11062842353292,Xihuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xihuaxian
place:cn-411623,411623,商水县,county,411600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96094758616716,Shangshuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shangshuixian
place:cn-411624,411624,沈丘县,county,411600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52729797795226,Shenqiuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shenqiuxian
place:cn-411625,411625,郸城县,county,411600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411627,411627,太康县,county,411600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96665943782542,Taikangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Taikangxian
place:cn-411628,411628,鹿邑县,county,411600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59579726815916,Luyixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luyixian
place:cn-411681,411681,项城市,county,411600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25230716975612,Xiangchengshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiangchengshi
place:cn-411700,411700,驻马店市,prefecture,410000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-411702,411702,驿城区,county,411700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-411721,411721,西平县,county,411700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B53222981120759,Xipingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xipingxian
place:cn-411722,411722,上蔡县,county,411700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62617200555443,Shangcaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shangcaixian
place:cn-411723,411723,平舆县,county,411700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B17278626690982,Pingyuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingyuxian
place:cn-411724,411724,正阳县,county,411700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55507691146729,Zhengyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhengyangxian
place:cn-411725,411725,确山县,county,411700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83134707412237,Queshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Queshanxian
place:cn-411726,411726,泌阳县,county,411700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61638108171693,Miyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Miyangxian
place:cn-411727,411727,汝南县,county,411700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6082279520202,Runanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Runanxian
place:cn-411728,411728,遂平县,county,411700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-411729,411729,新蔡县,county,411700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54720396840939,Xincaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xincaixian
place:cn-419001,419001,济源市,county,410000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B15977137196263,Jiyuanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 419000 → 410000；ADM2 唯一拼音匹配 Jiyuanshi
place:cn-420000,420000,湖北省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-420100,420100,武汉市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-420102,420102,江岸区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420103,420103,江汉区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420104,420104,硚口区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420105,420105,汉阳区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420106,420106,武昌区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420107,420107,青山区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-420111,420111,洪山区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-420112,420112,东西湖区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420113,420113,汉南区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420114,420114,蔡甸区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420115,420115,江夏区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420116,420116,黄陂区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420117,420117,新洲区,county,420100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-420200,420200,黄石市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-420202,420202,黄石港区,county,420200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420203,420203,西塞山区,county,420200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420204,420204,下陆区,county,420200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420205,420205,铁山区,county,420200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420222,420222,阳新县,county,420200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-420281,420281,大冶市,county,420200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420300,420300,十堰市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-420302,420302,茅箭区,county,420300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420303,420303,张湾区,county,420300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420304,420304,郧阳区,county,420300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420322,420322,郧西县,county,420300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70952185801457,Yunxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yunxixian
place:cn-420323,420323,竹山县,county,420300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B32027284094938,Zhushanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhushanxian
place:cn-420324,420324,竹溪县,county,420300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82152843073801,Zhuxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhuxixian
place:cn-420325,420325,房县,county,420300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79472628691226,Fangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fangxian
place:cn-420381,420381,丹江口市,county,420300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38924882798565,Danjiangkoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Danjiangkoushi
place:cn-420500,420500,宜昌市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-420502,420502,西陵区,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420503,420503,伍家岗区,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420504,420504,点军区,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420505,420505,猇亭区,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420506,420506,夷陵区,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420525,420525,远安县,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14993036892796,Yuananxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuananxian
place:cn-420526,420526,兴山县,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B30778979085880,Xingshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xingshanxian
place:cn-420527,420527,秭归县,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420528,420528,长阳土家族自治县,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99576930455664,Changyangtujiazuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changyangtujiazuzizhixian
place:cn-420529,420529,五峰土家族自治县,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6085068218532,Wufengtujiazuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wufengtujiazuzizhixian
place:cn-420581,420581,宜都市,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420582,420582,当阳市,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22601938197057,Dangyangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dangyangshi
place:cn-420583,420583,枝江市,county,420500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420600,420600,襄阳市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-420602,420602,襄城区,county,420600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-420606,420606,樊城区,county,420600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420607,420607,襄州区,county,420600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-420624,420624,南漳县,county,420600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B7115880881439,Nanzhangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanzhangxian
place:cn-420625,420625,谷城县,county,420600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-420626,420626,保康县,county,420600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B89856122207227,Baokangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baokangxian
place:cn-420682,420682,老河口市,county,420600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B87141244722393,Laohekoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Laohekoushi
place:cn-420683,420683,枣阳市,county,420600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420684,420684,宜城市,county,420600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39321730883511,Yichengshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yichengshi
place:cn-420700,420700,鄂州市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-420702,420702,梁子湖区,county,420700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420703,420703,华容区,county,420700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420704,420704,鄂城区,county,420700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420800,420800,荆门市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-420802,420802,东宝区,county,420800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420804,420804,掇刀区,county,420800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420822,420822,沙洋县,county,420800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420881,420881,钟祥市,county,420800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59929886266985,Zhongxiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhongxiangshi
place:cn-420882,420882,京山市,county,420800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420900,420900,孝感市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-420902,420902,孝南区,county,420900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420921,420921,孝昌县,county,420900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-420922,420922,大悟县,county,420900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20209791950793,Dawuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dawuxian
place:cn-420923,420923,云梦县,county,420900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29734823992587,Yunmengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yunmengxian
place:cn-420981,420981,应城市,county,420900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75225788854161,Yingchengshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yingchengshi
place:cn-420982,420982,安陆市,county,420900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45678856262825,Anlushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anlushi
place:cn-420984,420984,汉川市,county,420900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-421000,421000,荆州市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-421002,421002,沙市区,county,421000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-421003,421003,荆州区,county,421000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-421022,421022,公安县,county,421000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9048397080076,Gonganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gonganxian
place:cn-421024,421024,江陵县,county,421000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96624470518596,Jianglingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianglingxian
place:cn-421081,421081,石首市,county,421000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8285619165934,Shishoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shishoushi
place:cn-421083,421083,洪湖市,county,421000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50342463051977,Honghushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Honghushi
place:cn-421087,421087,松滋市,county,421000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-421088,421088,监利市,county,421000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-421100,421100,黄冈市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-421102,421102,黄州区,county,421100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-421121,421121,团风县,county,421100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-421122,421122,红安县,county,421100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9529097178729,Honganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Honganxian
place:cn-421123,421123,罗田县,county,421100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59895952694093,Luotianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luotianxian
place:cn-421124,421124,英山县,county,421100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-421125,421125,浠水县,county,421100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-421126,421126,蕲春县,county,421100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B69911371168899,Qichunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qichunxian
place:cn-421127,421127,黄梅县,county,421100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B33652089915736,Huangmeixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huangmeixian
place:cn-421181,421181,麻城市,county,421100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85613239075245,Machengshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Machengshi
place:cn-421182,421182,武穴市,county,421100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64934349609422,Wuxueshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuxueshi
place:cn-421200,421200,咸宁市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-421202,421202,咸安区,county,421200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-421221,421221,嘉鱼县,county,421200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B32983558612198,Jiayuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiayuxian
place:cn-421222,421222,通城县,county,421200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-421223,421223,崇阳县,county,421200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70532431314317,Chongyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chongyangxian
place:cn-421224,421224,通山县,county,421200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-421281,421281,赤壁市,county,421200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-421300,421300,随州市,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-421303,421303,曾都区,county,421300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-421321,421321,随县,county,421300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-421381,421381,广水市,county,421300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50043505500678,Guangshuishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guangshuishi
place:cn-422800,422800,恩施土家族苗族自治州,prefecture,420000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-422801,422801,恩施市,county,422800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54518230453719,Enshishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Enshishi
place:cn-422802,422802,利川市,county,422800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B58135321660879,Lichuanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lichuanshi
place:cn-422822,422822,建始县,county,422800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B53940528412094,Jianshixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianshixian
place:cn-422823,422823,巴东县,county,422800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83270265823441,Badongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Badongxian
place:cn-422825,422825,宣恩县,county,422800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B27395937985126,Xuanenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xuanenxian
place:cn-422826,422826,咸丰县,county,422800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66559238519647,Xianfengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xianfengxian
place:cn-422827,422827,来凤县,county,422800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36938148660277,Laifengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Laifengxian
place:cn-422828,422828,鹤峰县,county,422800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B80064700245826,Hefengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hefengxian
place:cn-429004,429004,仙桃市,county,420000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B60855200621799,Xiantaoshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 429000 → 420000；ADM2 唯一拼音匹配 Xiantaoshi
place:cn-429005,429005,潜江市,county,420000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B27976265204275,Qianjiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 429000 → 420000；ADM2 唯一拼音匹配 Qianjiangshi
place:cn-429006,429006,天门市,county,420000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84393989037078,Tianmenshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 429000 → 420000；ADM2 唯一拼音匹配 Tianmenshi
place:cn-429021,429021,神农架林区,county,420000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85032432469576,Shennongjialinqu,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 429000 → 420000；ADM2 唯一拼音匹配 Shennongjialinqu
place:cn-430000,430000,湖南省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-430100,430100,长沙市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-430102,430102,芙蓉区,county,430100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430103,430103,天心区,county,430100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430104,430104,岳麓区,county,430100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430105,430105,开福区,county,430100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430111,430111,雨花区,county,430100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-430112,430112,望城区,county,430100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430121,430121,长沙县,county,430100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41719367338221,Changshaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changshaxian
place:cn-430181,430181,浏阳市,county,430100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430182,430182,宁乡市,county,430100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430200,430200,株洲市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-430202,430202,荷塘区,county,430200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430203,430203,芦淞区,county,430200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430204,430204,石峰区,county,430200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430211,430211,天元区,county,430200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430212,430212,渌口区,county,430200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430223,430223,攸县,county,430200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19179665041659,Youxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Youxian
place:cn-430224,430224,茶陵县,county,430200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74456563163593,Chalingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chalingxian
place:cn-430225,430225,炎陵县,county,430200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-430281,430281,醴陵市,county,430200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B58036174254783,Lilingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lilingshi
place:cn-430300,430300,湘潭市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-430302,430302,雨湖区,county,430300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430304,430304,岳塘区,county,430300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430321,430321,湘潭县,county,430300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86900087147794,Xiangtanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiangtanxian
place:cn-430381,430381,湘乡市,county,430300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B30234534234292,Xiangxiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiangxiangshi
place:cn-430382,430382,韶山市,county,430300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430400,430400,衡阳市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-430405,430405,珠晖区,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430406,430406,雁峰区,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430407,430407,石鼓区,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430408,430408,蒸湘区,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430412,430412,南岳区,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430421,430421,衡阳县,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34077006692640,Hengyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hengyangxian
place:cn-430422,430422,衡南县,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92066016605548,Hengnanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hengnanxian
place:cn-430423,430423,衡山县,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-430424,430424,衡东县,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36913005944946,Hengdongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hengdongxian
place:cn-430426,430426,祁东县,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B32936611389076,Qidongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qidongxian
place:cn-430481,430481,耒阳市,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64193210644413,Leiyangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Leiyangshi
place:cn-430482,430482,常宁市,county,430400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430500,430500,邵阳市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-430502,430502,双清区,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430503,430503,大祥区,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430511,430511,北塔区,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430522,430522,新邵县,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430523,430523,邵阳县,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430524,430524,隆回县,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B18116448173822,Longhuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longhuixian
place:cn-430525,430525,洞口县,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25949593407679,Dongkouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongkouxian
place:cn-430527,430527,绥宁县,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-430528,430528,新宁县,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430529,430529,城步苗族自治县,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2703731406555,Chengbumiaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chengbumiaozuzizhixian
place:cn-430581,430581,武冈市,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-430582,430582,邵东市,county,430500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430600,430600,岳阳市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-430602,430602,岳阳楼区,county,430600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430603,430603,云溪区,county,430600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430611,430611,君山区,county,430600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430621,430621,岳阳县,county,430600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B44768888593389,Yueyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yueyangxian
place:cn-430623,430623,华容县,county,430600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B17844612193988,Huarongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huarongxian
place:cn-430624,430624,湘阴县,county,430600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B67338721103818,Xiangyinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiangyinxian
place:cn-430626,430626,平江县,county,430600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90965759328567,Pingjiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingjiangxian
place:cn-430681,430681,汨罗市,county,430600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51477400341578,Miluoshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Miluoshi
place:cn-430682,430682,临湘市,county,430600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B42183204213930,Linxiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linxiangshi
place:cn-430700,430700,常德市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-430702,430702,武陵区,county,430700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430703,430703,鼎城区,county,430700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430721,430721,安乡县,county,430700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B81554306690473,Anxiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anxiangxian
place:cn-430722,430722,汉寿县,county,430700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56896331373363,Hanshouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hanshouxian
place:cn-430723,430723,澧县,county,430700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-430724,430724,临澧县,county,430700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22870349933730,Linlixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linlixian
place:cn-430725,430725,桃源县,county,430700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-430726,430726,石门县,county,430700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98784390804278,Shimenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shimenxian
place:cn-430781,430781,津市市,county,430700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B89771115273155,Jinshishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinshishi
place:cn-430800,430800,张家界市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-430802,430802,永定区,county,430800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-430811,430811,武陵源区,county,430800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430821,430821,慈利县,county,430800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430822,430822,桑植县,county,430800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430900,430900,益阳市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-430902,430902,资阳区,county,430900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-430903,430903,赫山区,county,430900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-430921,430921,南县,county,430900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48723612203998,Nanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanxian
place:cn-430922,430922,桃江县,county,430900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92236610357248,Taojiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Taojiangxian
place:cn-430923,430923,安化县,county,430900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99031090286931,Anhuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anhuaxian
place:cn-430981,430981,沅江市,county,430900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90464021262889,Yuanjiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuanjiangshi
place:cn-431000,431000,郴州市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-431002,431002,北湖区,county,431000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-431003,431003,苏仙区,county,431000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-431021,431021,桂阳县,county,431000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B523615453255,Guiyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guiyangxian
place:cn-431022,431022,宜章县,county,431000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B80086875950659,Yizhangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yizhangxian
place:cn-431023,431023,永兴县,county,431000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B13515438475644,Yongxingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongxingxian
place:cn-431024,431024,嘉禾县,county,431000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-431025,431025,临武县,county,431000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B33244958809444,Linwuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linwuxian
place:cn-431026,431026,汝城县,county,431000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95256564001181,Ruchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ruchengxian
place:cn-431027,431027,桂东县,county,431000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B46549354108965,Guidongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guidongxian
place:cn-431028,431028,安仁县,county,431000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B80421911447528,Anrenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anrenxian
place:cn-431081,431081,资兴市,county,431000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3078937229580,Zixingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zixingshi
place:cn-431100,431100,永州市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-431102,431102,零陵区,county,431100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-431103,431103,冷水滩区,county,431100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-431122,431122,东安县,county,431100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5924148913405,Donganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Donganxian
place:cn-431123,431123,双牌县,county,431100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95440599871717,Shuangpaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shuangpaixian
place:cn-431124,431124,道县,county,431100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92796036567786,Daoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Daoxian
place:cn-431125,431125,江永县,county,431100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B23465728221922,Jiangyongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiangyongxian
place:cn-431126,431126,宁远县,county,431100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14415354149273,Ningyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ningyuanxian
place:cn-431127,431127,蓝山县,county,431100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31837882827561,Lanshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lanshanxian
place:cn-431128,431128,新田县,county,431100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B10035790927173,Xintianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xintianxian
place:cn-431129,431129,江华瑶族自治县,county,431100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47719424166278,Jianghuayaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianghuayaozuzizhixian
place:cn-431181,431181,祁阳市,county,431100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-431200,431200,怀化市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-431202,431202,鹤城区,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-431221,431221,中方县,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-431222,431222,沅陵县,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62552484302053,Yuanlingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuanlingxian
place:cn-431223,431223,辰溪县,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-431224,431224,溆浦县,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92967278599953,Xupuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xupuxian
place:cn-431225,431225,会同县,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39353685589613,Huitongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huitongxian
place:cn-431226,431226,麻阳苗族自治县,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22216868831768,Mayangmiaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mayangmiaozuzizhixian
place:cn-431227,431227,新晃侗族自治县,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B72618793977319,Xinhuangdongzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinhuangdongzuzizhixian
place:cn-431228,431228,芷江侗族自治县,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-431229,431229,靖州苗族侗族自治县,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-431230,431230,通道侗族自治县,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-431281,431281,洪江市,county,431200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73910928059416,Hongjiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hongjiangshi
place:cn-431300,431300,娄底市,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-431302,431302,娄星区,county,431300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-431321,431321,双峰县,county,431300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85750727036901,Shuangfengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shuangfengxian
place:cn-431322,431322,新化县,county,431300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74377538565657,Xinhuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinhuaxian
place:cn-431381,431381,冷水江市,county,431300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B67716843335198,Lengshuijiangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lengshuijiangshi
place:cn-431382,431382,涟源市,county,431300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57117829941514,Lianyuanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lianyuanshi
place:cn-433100,433100,湘西土家族苗族自治州,prefecture,430000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-433101,433101,吉首市,county,433100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45646665441180,Jishoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jishoushi
place:cn-433122,433122,泸溪县,county,433100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-433123,433123,凤凰县,county,433100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55957651717072,Fenghuangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fenghuangxian
place:cn-433124,433124,花垣县,county,433100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43192161150735,Huayuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huayuanxian
place:cn-433125,433125,保靖县,county,433100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B76756762086633,Baojingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baojingxian
place:cn-433126,433126,古丈县,county,433100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B15433557997872,Guzhangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guzhangxian
place:cn-433127,433127,永顺县,county,433100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35553151358336,Yongshunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongshunxian
place:cn-433130,433130,龙山县,county,433100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45513647605851,Longshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longshanxian
place:cn-440000,440000,广东省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-440100,440100,广州市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-440103,440103,荔湾区,county,440100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440104,440104,越秀区,county,440100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440105,440105,海珠区,county,440100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440106,440106,天河区,county,440100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440111,440111,白云区,county,440100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440112,440112,黄埔区,county,440100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440113,440113,番禺区,county,440100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440114,440114,花都区,county,440100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440115,440115,南沙区,county,440100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440117,440117,从化区,county,440100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440118,440118,增城区,county,440100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440200,440200,韶关市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-440203,440203,武江区,county,440200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440204,440204,浈江区,county,440200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440205,440205,曲江区,county,440200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440222,440222,始兴县,county,440200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86892600754472,Shixingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shixingxian
place:cn-440224,440224,仁化县,county,440200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B76272289895068,Renhuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Renhuaxian
place:cn-440229,440229,翁源县,county,440200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440232,440232,乳源瑶族自治县,county,440200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66908718771842,Ruyuanyaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ruyuanyaozuzizhixian
place:cn-440233,440233,新丰县,county,440200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440281,440281,乐昌市,county,440200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440282,440282,南雄市,county,440200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440300,440300,深圳市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-440303,440303,罗湖区,county,440300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440304,440304,福田区,county,440300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440305,440305,南山区,county,440300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440306,440306,宝安区,county,440300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440307,440307,龙岗区,county,440300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440308,440308,盐田区,county,440300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440309,440309,龙华区,county,440300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440310,440310,坪山区,county,440300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440311,440311,光明区,county,440300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440400,440400,珠海市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-440402,440402,香洲区,county,440400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440403,440403,斗门区,county,440400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440404,440404,金湾区,county,440400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440500,440500,汕头市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-440507,440507,龙湖区,county,440500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440511,440511,金平区,county,440500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440512,440512,濠江区,county,440500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440513,440513,潮阳区,county,440500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440514,440514,潮南区,county,440500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440515,440515,澄海区,county,440500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440523,440523,南澳县,county,440500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47839165615513,Nanaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanaoxian
place:cn-440600,440600,佛山市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-440604,440604,禅城区,county,440600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440605,440605,南海区,county,440600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440606,440606,顺德区,county,440600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440607,440607,三水区,county,440600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440608,440608,高明区,county,440600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440700,440700,江门市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-440703,440703,蓬江区,county,440700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440704,440704,江海区,county,440700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440705,440705,新会区,county,440700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440781,440781,台山市,county,440700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64916188375107,Taishanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Taishanshi
place:cn-440783,440783,开平市,county,440700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12258272370747,Kaipingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kaipingshi
place:cn-440784,440784,鹤山市,county,440700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440785,440785,恩平市,county,440700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93697739867414,Enpingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Enpingshi
place:cn-440800,440800,湛江市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-440802,440802,赤坎区,county,440800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440803,440803,霞山区,county,440800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440804,440804,坡头区,county,440800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440811,440811,麻章区,county,440800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440823,440823,遂溪县,county,440800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-440825,440825,徐闻县,county,440800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78973254528560,Xuwenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xuwenxian
place:cn-440881,440881,廉江市,county,440800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440882,440882,雷州市,county,440800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440883,440883,吴川市,county,440800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90470795224142,Wuchuanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuchuanshi
place:cn-440900,440900,茂名市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-440902,440902,茂南区,county,440900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440904,440904,电白区,county,440900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-440981,440981,高州市,county,440900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35416849225692,Gaozhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaozhoushi
place:cn-440982,440982,化州市,county,440900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59014028549632,Huazhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huazhoushi
place:cn-440983,440983,信宜市,county,440900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-441200,441200,肇庆市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-441202,441202,端州区,county,441200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441203,441203,鼎湖区,county,441200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441204,441204,高要区,county,441200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441223,441223,广宁县,county,441200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57638199041654,Guangningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guangningxian
place:cn-441224,441224,怀集县,county,441200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19894710040929,Huaijixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huaijixian
place:cn-441225,441225,封开县,county,441200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90712148595772,Fengkaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fengkaixian
place:cn-441226,441226,德庆县,county,441200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-441284,441284,四会市,county,441200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52216203262250,Sihuishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Sihuishi
place:cn-441300,441300,惠州市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-441302,441302,惠城区,county,441300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441303,441303,惠阳区,county,441300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441322,441322,博罗县,county,441300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88884426413746,Boluoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Boluoxian
place:cn-441323,441323,惠东县,county,441300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-441324,441324,龙门县,county,441300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38331625545684,Longmenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longmenxian
place:cn-441400,441400,梅州市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-441402,441402,梅江区,county,441400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441403,441403,梅县区,county,441400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441422,441422,大埔县,county,441400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B40827597599959,Dapuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dapuxian
place:cn-441423,441423,丰顺县,county,441400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37419515135684,Fengshunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fengshunxian
place:cn-441424,441424,五华县,county,441400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34914005005648,Wuhuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuhuaxian
place:cn-441426,441426,平远县,county,441400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-441427,441427,蕉岭县,county,441400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95816601250462,Jiaolingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiaolingxian
place:cn-441481,441481,兴宁市,county,441400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B17608034678944,Xingningshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xingningshi
place:cn-441500,441500,汕尾市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-441502,441502,城区,county,441500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-441521,441521,海丰县,county,441500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38338809131920,Haifengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Haifengxian
place:cn-441523,441523,陆河县,county,441500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441581,441581,陆丰市,county,441500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-441600,441600,河源市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-441602,441602,源城区,county,441600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441621,441621,紫金县,county,441600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441622,441622,龙川县,county,441600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-441623,441623,连平县,county,441600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8366925268148,Lianpingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lianpingxian
place:cn-441624,441624,和平县,county,441600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2770952645956,Hepingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hepingxian
place:cn-441625,441625,东源县,county,441600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441700,441700,阳江市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-441702,441702,江城区,county,441700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441704,441704,阳东区,county,441700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441721,441721,阳西县,county,441700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95277244028777,Yangxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yangxixian
place:cn-441781,441781,阳春市,county,441700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441800,441800,清远市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-441802,441802,清城区,county,441800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441803,441803,清新区,county,441800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441821,441821,佛冈县,county,441800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62337056358666,Fogangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fogangxian
place:cn-441823,441823,阳山县,county,441800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94606119266005,Yangshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yangshanxian
place:cn-441825,441825,连山壮族瑶族自治县,county,441800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-441826,441826,连南瑶族自治县,county,441800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29773239845140,Liannanyaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Liannanyaozuzizhixian
place:cn-441881,441881,英德市,county,441800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77535138951060,Yingdeshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yingdeshi
place:cn-441882,441882,连州市,county,441800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21274946363178,Lianzhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lianzhoushi
place:cn-441900,441900,东莞市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-442000,442000,中山市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-445100,445100,潮州市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-445102,445102,湘桥区,county,445100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-445103,445103,潮安区,county,445100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-445122,445122,饶平县,county,445100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78001466735071,Raopingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Raopingxian
place:cn-445200,445200,揭阳市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-445202,445202,榕城区,county,445200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-445203,445203,揭东区,county,445200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-445222,445222,揭西县,county,445200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66356980534214,Jiexixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiexixian
place:cn-445224,445224,惠来县,county,445200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B42704411692482,Huilaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huilaixian
place:cn-445281,445281,普宁市,county,445200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36427803126994,Puningshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Puningshi
place:cn-445300,445300,云浮市,prefecture,440000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-445302,445302,云城区,county,445300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-445303,445303,云安区,county,445300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-445321,445321,新兴县,county,445300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47587357578303,Xinxingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinxingxian
place:cn-445322,445322,郁南县,county,445300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29214488763632,Yunanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yunanxian
place:cn-445381,445381,罗定市,county,445300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1643752484532,Luodingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luodingshi
place:cn-450000,450000,广西壮族自治区,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-450100,450100,南宁市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-450102,450102,兴宁区,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450103,450103,青秀区,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450105,450105,江南区,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450107,450107,西乡塘区,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450108,450108,良庆区,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450109,450109,邕宁区,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450110,450110,武鸣区,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450123,450123,隆安县,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2033650787942,Longanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longanxian
place:cn-450124,450124,马山县,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52304964201578,Mashanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mashanxian
place:cn-450125,450125,上林县,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75559495982426,Shanglinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shanglinxian
place:cn-450126,450126,宾阳县,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B11386974868733,Binyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Binyangxian
place:cn-450181,450181,横州市,county,450100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450200,450200,柳州市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-450202,450202,城中区,county,450200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-450203,450203,鱼峰区,county,450200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450204,450204,柳南区,county,450200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450205,450205,柳北区,county,450200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450206,450206,柳江区,county,450200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450222,450222,柳城县,county,450200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77288161352453,Liuchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Liuchengxian
place:cn-450223,450223,鹿寨县,county,450200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450224,450224,融安县,county,450200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75233313708497,Ronganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ronganxian
place:cn-450225,450225,融水苗族自治县,county,450200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3705885122066,Rongshuimiaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Rongshuimiaozuzizhixian
place:cn-450226,450226,三江侗族自治县,county,450200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450300,450300,桂林市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-450302,450302,秀峰区,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450303,450303,叠彩区,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450304,450304,象山区,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-450305,450305,七星区,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450311,450311,雁山区,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450312,450312,临桂区,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450321,450321,阳朔县,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450323,450323,灵川县,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-450324,450324,全州县,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77313722911095,Quanzhouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Quanzhouxian
place:cn-450325,450325,兴安县,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-450326,450326,永福县,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B11374124837351,Yongfuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongfuxian
place:cn-450327,450327,灌阳县,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66405326872057,Guanyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guanyangxian
place:cn-450328,450328,龙胜各族自治县,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450329,450329,资源县,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22147912838561,Ziyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ziyuanxian
place:cn-450330,450330,平乐县,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B30229600690581,Pinglexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pinglexian
place:cn-450332,450332,恭城瑶族自治县,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29032778689875,Gongchengyaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gongchengyaozuzizhixian
place:cn-450381,450381,荔浦市,county,450300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450400,450400,梧州市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-450403,450403,万秀区,county,450400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450405,450405,长洲区,county,450400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450406,450406,龙圩区,county,450400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450421,450421,苍梧县,county,450400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450422,450422,藤县,county,450400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450423,450423,蒙山县,county,450400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57935643580189,Mengshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mengshanxian
place:cn-450481,450481,岑溪市,county,450400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450500,450500,北海市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-450502,450502,海城区,county,450500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450503,450503,银海区,county,450500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450512,450512,铁山港区,county,450500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450521,450521,合浦县,county,450500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19868960828514,Hepuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hepuxian
place:cn-450600,450600,防城港市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-450602,450602,港口区,county,450600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450603,450603,防城区,county,450600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450621,450621,上思县,county,450600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8306530590796,Shangsixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shangsixian
place:cn-450681,450681,东兴市,county,450600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450700,450700,钦州市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-450702,450702,钦南区,county,450700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450703,450703,钦北区,county,450700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450721,450721,灵山县,county,450700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B26690160376255,Lingshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lingshanxian
place:cn-450722,450722,浦北县,county,450700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47611300766307,Pubeixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pubeixian
place:cn-450800,450800,贵港市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-450802,450802,港北区,county,450800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450803,450803,港南区,county,450800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450804,450804,覃塘区,county,450800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450821,450821,平南县,county,450800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-450881,450881,桂平市,county,450800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B58322219662995,Guipingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guipingshi
place:cn-450900,450900,玉林市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-450902,450902,玉州区,county,450900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450903,450903,福绵区,county,450900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450921,450921,容县,county,450900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-450922,450922,陆川县,county,450900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74040811495822,Luchuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luchuanxian
place:cn-450923,450923,博白县,county,450900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B53915190353866,Bobaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Bobaixian
place:cn-450924,450924,兴业县,county,450900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-450981,450981,北流市,county,450900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B67003966243436,Beiliushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Beiliushi
place:cn-451000,451000,百色市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-451002,451002,右江区,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451003,451003,田阳区,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451022,451022,田东县,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88397834773158,Tiandongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tiandongxian
place:cn-451024,451024,德保县,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99445360872637,Debaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Debaoxian
place:cn-451026,451026,那坡县,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B32075492285057,Napoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Napoxian
place:cn-451027,451027,凌云县,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14391906061712,Lingyunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lingyunxian
place:cn-451028,451028,乐业县,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71420233595982,Leyexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Leyexian
place:cn-451029,451029,田林县,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12900023256683,Tianlinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tianlinxian
place:cn-451030,451030,西林县,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B40480604852636,Xilinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xilinxian
place:cn-451031,451031,隆林各族自治县,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B18423645201900,Longlingezuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longlingezuzizhixian
place:cn-451081,451081,靖西市,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451082,451082,平果市,county,451000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451100,451100,贺州市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-451102,451102,八步区,county,451100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451103,451103,平桂区,county,451100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451121,451121,昭平县,county,451100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-451122,451122,钟山县,county,451100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B81653312527897,Zhongshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhongshanxian
place:cn-451123,451123,富川瑶族自治县,county,451100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43925354322772,Fuchuanyaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fuchuanyaozuzizhixian
place:cn-451200,451200,河池市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-451202,451202,金城江区,county,451200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451203,451203,宜州区,county,451200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-451221,451221,南丹县,county,451200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2649331524078,Nandanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nandanxian
place:cn-451222,451222,天峨县,county,451200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451223,451223,凤山县,county,451200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-451224,451224,东兰县,county,451200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24204237780737,Donglanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Donglanxian
place:cn-451225,451225,罗城仫佬族自治县,county,451200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451226,451226,环江毛南族自治县,county,451200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86734620316459,Huanjiangmaonanzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huanjiangmaonanzuzizhixian
place:cn-451227,451227,巴马瑶族自治县,county,451200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97789498538539,Bamayaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Bamayaozuzizhixian
place:cn-451228,451228,都安瑶族自治县,county,451200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451229,451229,大化瑶族自治县,county,451200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B15295182424688,Dahuayaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dahuayaozuzizhixian
place:cn-451300,451300,来宾市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-451302,451302,兴宾区,county,451300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451321,451321,忻城县,county,451300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-451322,451322,象州县,county,451300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84281685795050,Xiangzhouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiangzhouxian
place:cn-451323,451323,武宣县,county,451300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5503806020979,Wuxuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuxuanxian
place:cn-451324,451324,金秀瑶族自治县,county,451300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B68011043448207,Jinxiuyaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinxiuyaozuzizhixian
place:cn-451381,451381,合山市,county,451300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-451400,451400,崇左市,prefecture,450000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-451402,451402,江州区,county,451400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-451421,451421,扶绥县,county,451400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71641756163868,Fusuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fusuixian
place:cn-451422,451422,宁明县,county,451400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24445486288332,Ningmingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ningmingxian
place:cn-451423,451423,龙州县,county,451400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B46978756476047,Longzhouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longzhouxian
place:cn-451424,451424,大新县,county,451400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31967187012085,Daxinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Daxinxian
place:cn-451425,451425,天等县,county,451400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B11085886687529,Tiandengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tiandengxian
place:cn-451481,451481,凭祥市,county,451400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-460000,460000,海南省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-460100,460100,海口市,prefecture,460000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-460105,460105,秀英区,county,460100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-460106,460106,龙华区,county,460100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-460107,460107,琼山区,county,460100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-460108,460108,美兰区,county,460100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-460200,460200,三亚市,prefecture,460000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-460202,460202,海棠区,county,460200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-460203,460203,吉阳区,county,460200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-460204,460204,天涯区,county,460200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-460205,460205,崖州区,county,460200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-460300,460300,三沙市,prefecture,460000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-460302,460302,西沙区,county,460300,mca-2024,mca-2024,2024,2024,2017,,,今界为 2017 年近似，名称为 2024 年；代码仅见于民政部 2024（modood 2.7.0 无此码）；台港澳/三沙等敏感码跳过 ADM2 名匹配
place:cn-460303,460303,南沙区,county,460300,mca-2024,mca-2024,2024,2024,2017,,,今界为 2017 年近似，名称为 2024 年；代码仅见于民政部 2024（modood 2.7.0 无此码）；台港澳/三沙等敏感码跳过 ADM2 名匹配
place:cn-460400,460400,儋州市,prefecture,460000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-469001,469001,五指山市,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-469002,469002,琼海市,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B87782309196497,Qionghaishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；ADM2 唯一拼音匹配 Qionghaishi
place:cn-469005,469005,文昌市,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-469006,469006,万宁市,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B42599245130625,Wanningshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；ADM2 唯一拼音匹配 Wanningshi
place:cn-469007,469007,东方市,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-469021,469021,定安县,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82960244806798,Dinganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；ADM2 唯一拼音匹配 Dinganxian
place:cn-469022,469022,屯昌县,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38709981190197,Tunchangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；ADM2 唯一拼音匹配 Tunchangxian
place:cn-469023,469023,澄迈县,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B7979903099841,Chengmaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；ADM2 唯一拼音匹配 Chengmaixian
place:cn-469024,469024,临高县,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98891327369808,Lingaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；ADM2 唯一拼音匹配 Lingaoxian
place:cn-469025,469025,白沙黎族自治县,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70320302334749,Baishalizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；ADM2 唯一拼音匹配 Baishalizuzizhixian
place:cn-469026,469026,昌江黎族自治县,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88042861362346,Changjianglizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；ADM2 唯一拼音匹配 Changjianglizuzizhixian
place:cn-469027,469027,乐东黎族自治县,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50589627480209,Ledonglizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；ADM2 唯一拼音匹配 Ledonglizuzizhixian
place:cn-469028,469028,陵水黎族自治县,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-469029,469029,保亭黎族苗族自治县,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85583949591367,Baotinglizumiaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；ADM2 唯一拼音匹配 Baotinglizumiaozuzizhixian
place:cn-469030,469030,琼中黎族苗族自治县,county,460000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B53008264931106,Qiongzhonglizumiaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 469000 → 460000；ADM2 唯一拼音匹配 Qiongzhonglizumiaozuzizhixian
place:cn-500000,500000,重庆市,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-500101,500101,万州区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500102,500102,涪陵区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500103,500103,渝中区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500104,500104,大渡口区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500105,500105,江北区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；今政区县级去调拼音不唯一，拒绝匹配
place:cn-500106,500106,沙坪坝区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500107,500107,九龙坡区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500108,500108,南岸区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500109,500109,北碚区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500110,500110,綦江区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500111,500111,大足区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500112,500112,渝北区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500113,500113,巴南区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500114,500114,黔江区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500115,500115,长寿区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500116,500116,江津区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500117,500117,合川区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500118,500118,永川区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500119,500119,南川区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500120,500120,璧山区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500151,500151,铜梁区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500152,500152,潼南区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500153,500153,荣昌区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500154,500154,开州区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500155,500155,梁平区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500156,500156,武隆区,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500100 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500229,500229,城口县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2280889616396,Chengkouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；ADM2 唯一拼音匹配 Chengkouxian
place:cn-500230,500230,丰都县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500231,500231,垫江县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75311953663492,Dianjiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；ADM2 唯一拼音匹配 Dianjiangxian
place:cn-500233,500233,忠县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B58286340999894,Zhongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；ADM2 唯一拼音匹配 Zhongxian
place:cn-500235,500235,云阳县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B28870905079762,Yunyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；ADM2 唯一拼音匹配 Yunyangxian
place:cn-500236,500236,奉节县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75915877381439,Fengjiexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；ADM2 唯一拼音匹配 Fengjiexian
place:cn-500237,500237,巫山县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；今政区县级去调拼音不唯一，拒绝匹配
place:cn-500238,500238,巫溪县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；ADM2 shapeName 重名，拒绝匹配
place:cn-500240,500240,石柱土家族自治县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41039470029518,Shizhutujiazuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；ADM2 唯一拼音匹配 Shizhutujiazuzizhixian
place:cn-500241,500241,秀山土家族苗族自治县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4851709447471,Xiushantujiazumiaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；ADM2 唯一拼音匹配 Xiushantujiazumiaozuzizhixian
place:cn-500242,500242,酉阳土家族苗族自治县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-500243,500243,彭水苗族土家族自治县,county,500000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88397337248145,Pengshuimiaozutujiazuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 500200 → 500000；ADM2 唯一拼音匹配 Pengshuimiaozutujiazuzizhixian
place:cn-510000,510000,四川省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-510100,510100,成都市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-510104,510104,锦江区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510105,510105,青羊区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510106,510106,金牛区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510107,510107,武侯区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510108,510108,成华区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510112,510112,龙泉驿区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510113,510113,青白江区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510114,510114,新都区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-510115,510115,温江区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510116,510116,双流区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510117,510117,郫都区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510118,510118,新津区,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510121,510121,金堂县,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B27977802378710,Jintangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jintangxian
place:cn-510129,510129,大邑县,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78273984673431,Dayixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dayixian
place:cn-510131,510131,蒲江县,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-510181,510181,都江堰市,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4584825397219,Dujiangyanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dujiangyanshi
place:cn-510182,510182,彭州市,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96441836459158,Pengzhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pengzhoushi
place:cn-510183,510183,邛崃市,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510184,510184,崇州市,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B15176109432991,Chongzhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chongzhoushi
place:cn-510185,510185,简阳市,county,510100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-510300,510300,自贡市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-510302,510302,自流井区,county,510300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510303,510303,贡井区,county,510300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510304,510304,大安区,county,510300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510311,510311,沿滩区,county,510300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510321,510321,荣县,county,510300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-510322,510322,富顺县,county,510300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-510400,510400,攀枝花市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-510402,510402,东区,county,510400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510403,510403,西区,county,510400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510411,510411,仁和区,county,510400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510421,510421,米易县,county,510400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73600363846260,Miyixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Miyixian
place:cn-510422,510422,盐边县,county,510400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B63005050969974,Yanbianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yanbianxian
place:cn-510500,510500,泸州市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-510502,510502,江阳区,county,510500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510503,510503,纳溪区,county,510500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510504,510504,龙马潭区,county,510500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510521,510521,泸县,county,510500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4573551783963,Luxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luxian
place:cn-510522,510522,合江县,county,510500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B46135473164586,Hejiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hejiangxian
place:cn-510524,510524,叙永县,county,510500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36041200639994,Xuyongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xuyongxian
place:cn-510525,510525,古蔺县,county,510500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47090429207793,Gulinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gulinxian
place:cn-510600,510600,德阳市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-510603,510603,旌阳区,county,510600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510604,510604,罗江区,county,510600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-510623,510623,中江县,county,510600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B30341791442731,Zhongjiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhongjiangxian
place:cn-510681,510681,广汉市,county,510600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55258020624391,Guanghanshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guanghanshi
place:cn-510682,510682,什邡市,county,510600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510683,510683,绵竹市,county,510600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510700,510700,绵阳市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-510703,510703,涪城区,county,510700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510704,510704,游仙区,county,510700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510705,510705,安州区,county,510700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510722,510722,三台县,county,510700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510723,510723,盐亭县,county,510700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86424375422592,Yantingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yantingxian
place:cn-510725,510725,梓潼县,county,510700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510726,510726,北川羌族自治县,county,510700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510727,510727,平武县,county,510700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86439445166416,Pingwuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingwuxian
place:cn-510781,510781,江油市,county,510700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8596567992624,Jiangyoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiangyoushi
place:cn-510800,510800,广元市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-510802,510802,利州区,county,510800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510811,510811,昭化区,county,510800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510812,510812,朝天区,county,510800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510821,510821,旺苍县,county,510800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510822,510822,青川县,county,510800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36041845210801,Qingchuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingchuanxian
place:cn-510823,510823,剑阁县,county,510800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B33042881604155,Jiangexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiangexian
place:cn-510824,510824,苍溪县,county,510800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510900,510900,遂宁市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-510903,510903,船山区,county,510900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510904,510904,安居区,county,510900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510921,510921,蓬溪县,county,510900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78659963754114,Pengxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pengxixian
place:cn-510923,510923,大英县,county,510900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-510981,510981,射洪市,county,510900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511000,511000,内江市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-511002,511002,市中区,county,511000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-511011,511011,东兴区,county,511000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511024,511024,威远县,county,511000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-511025,511025,资中县,county,511000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B27690331557972,Zizhongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zizhongxian
place:cn-511083,511083,隆昌市,county,511000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511100,511100,乐山市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-511102,511102,市中区,county,511100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-511111,511111,沙湾区,county,511100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511112,511112,五通桥区,county,511100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511113,511113,金口河区,county,511100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37882683065696,Jinkouhequ,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinkouhequ
place:cn-511123,511123,犍为县,county,511100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511124,511124,井研县,county,511100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511126,511126,夹江县,county,511100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65904297882283,Jiajiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiajiangxian
place:cn-511129,511129,沐川县,county,511100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B76307888558924,Muchuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Muchuanxian
place:cn-511132,511132,峨边彝族自治县,county,511100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511133,511133,马边彝族自治县,county,511100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77495779356693,Mabianyizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mabianyizuzizhixian
place:cn-511181,511181,峨眉山市,county,511100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511300,511300,南充市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-511302,511302,顺庆区,county,511300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511303,511303,高坪区,county,511300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511304,511304,嘉陵区,county,511300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511321,511321,南部县,county,511300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66326315040768,Nanbuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanbuxian
place:cn-511322,511322,营山县,county,511300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-511323,511323,蓬安县,county,511300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92501194129581,Penganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Penganxian
place:cn-511324,511324,仪陇县,county,511300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95345789790188,Yilongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yilongxian
place:cn-511325,511325,西充县,county,511300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57740815223929,Xichongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xichongxian
place:cn-511381,511381,阆中市,county,511300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91773014733924,Langzhongshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Langzhongshi
place:cn-511400,511400,眉山市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-511402,511402,东坡区,county,511400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511403,511403,彭山区,county,511400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511421,511421,仁寿县,county,511400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5485572403907,Renshouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Renshouxian
place:cn-511423,511423,洪雅县,county,511400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47800079203289,Hongyaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hongyaxian
place:cn-511424,511424,丹棱县,county,511400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511425,511425,青神县,county,511400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B87133434189568,Qingshenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingshenxian
place:cn-511500,511500,宜宾市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-511502,511502,翠屏区,county,511500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511503,511503,南溪区,county,511500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511504,511504,叙州区,county,511500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511523,511523,江安县,county,511500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99445234563649,Jianganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianganxian
place:cn-511524,511524,长宁县,county,511500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-511525,511525,高县,county,511500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66715265231630,Gaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaoxian
place:cn-511526,511526,珙县,county,511500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-511527,511527,筠连县,county,511500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511528,511528,兴文县,county,511500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99496849152015,Xingwenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xingwenxian
place:cn-511529,511529,屏山县,county,511500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-511600,511600,广安市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-511602,511602,广安区,county,511600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511603,511603,前锋区,county,511600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511621,511621,岳池县,county,511600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8936190947302,Yuechixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuechixian
place:cn-511622,511622,武胜县,county,511600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61211668117026,Wushengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wushengxian
place:cn-511623,511623,邻水县,county,511600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55321897076252,Linshuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linshuixian
place:cn-511681,511681,华蓥市,county,511600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1340487827058,Huayingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huayingshi
place:cn-511700,511700,达州市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-511702,511702,通川区,county,511700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511703,511703,达川区,county,511700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511722,511722,宣汉县,county,511700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75629918139624,Xuanhanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xuanhanxian
place:cn-511723,511723,开江县,county,511700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66120266655814,Kaijiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kaijiangxian
place:cn-511724,511724,大竹县,county,511700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-511725,511725,渠县,county,511700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-511781,511781,万源市,county,511700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511800,511800,雅安市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-511802,511802,雨城区,county,511800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511803,511803,名山区,county,511800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-511822,511822,荥经县,county,511800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511823,511823,汉源县,county,511800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82571536959459,Hanyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hanyuanxian
place:cn-511824,511824,石棉县,county,511800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75735248015336,Shimianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shimianxian
place:cn-511825,511825,天全县,county,511800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B67382669517001,Tianquanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tianquanxian
place:cn-511826,511826,芦山县,county,511800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-511827,511827,宝兴县,county,511800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B26108585816208,Baoxingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baoxingxian
place:cn-511900,511900,巴中市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-511902,511902,巴州区,county,511900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511903,511903,恩阳区,county,511900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-511921,511921,通江县,county,511900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98829549112889,Tongjiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tongjiangxian
place:cn-511922,511922,南江县,county,511900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12000344894114,Nanjiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanjiangxian
place:cn-511923,511923,平昌县,county,511900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29428990506314,Pingchangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingchangxian
place:cn-512000,512000,资阳市,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-512002,512002,雁江区,county,512000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-512021,512021,安岳县,county,512000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B60229538345984,Anyuexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anyuexian
place:cn-512022,512022,乐至县,county,512000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2077684843818,Lezhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lezhixian
place:cn-513200,513200,阿坝藏族羌族自治州,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-513201,513201,马尔康市,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-513221,513221,汶川县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B11913856187429,Wenchuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wenchuanxian
place:cn-513222,513222,理县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-513223,513223,茂县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B27449390432032,Maoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Maoxian
place:cn-513224,513224,松潘县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-513225,513225,九寨沟县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-513226,513226,金川县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96590770940609,Jinchuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinchuanxian
place:cn-513227,513227,小金县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9271780132400,Xiaojinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiaojinxian
place:cn-513228,513228,黑水县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B72527995349728,Heishuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Heishuixian
place:cn-513230,513230,壤塘县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31584297203883,Rangtangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Rangtangxian
place:cn-513231,513231,阿坝县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47014980073641,Abaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Abaxian
place:cn-513232,513232,若尔盖县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B44609154216557,Ruoergaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ruoergaixian
place:cn-513233,513233,红原县,county,513200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97254035259854,Hongyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hongyuanxian
place:cn-513300,513300,甘孜藏族自治州,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-513301,513301,康定市,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-513322,513322,泸定县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B23326850448082,Ludingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ludingxian
place:cn-513323,513323,丹巴县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86706643635807,Danbaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Danbaxian
place:cn-513324,513324,九龙县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74261219630317,Jiulongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiulongxian
place:cn-513325,513325,雅江县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62345811013503,Yajiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yajiangxian
place:cn-513326,513326,道孚县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35412891437316,Daofuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Daofuxian
place:cn-513327,513327,炉霍县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-513328,513328,甘孜县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-513329,513329,新龙县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61252282595237,Xinlongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinlongxian
place:cn-513330,513330,德格县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74822957782790,Degexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Degexian
place:cn-513331,513331,白玉县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77624704817132,Baiyuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baiyuxian
place:cn-513332,513332,石渠县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43185565483198,Shiquxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shiquxian
place:cn-513333,513333,色达县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-513334,513334,理塘县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55184179127017,Litangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Litangxian
place:cn-513335,513335,巴塘县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93800386737284,Batangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Batangxian
place:cn-513336,513336,乡城县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-513337,513337,稻城县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22886367507423,Daochengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Daochengxian
place:cn-513338,513338,得荣县,county,513300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22120662831852,Derongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Derongxian
place:cn-513400,513400,凉山彝族自治州,prefecture,510000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-513401,513401,西昌市,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35342422356290,Xichangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xichangshi
place:cn-513402,513402,会理市,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-513422,513422,木里藏族自治县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-513423,513423,盐源县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22517944121367,Yanyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yanyuanxian
place:cn-513424,513424,德昌县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36550991536450,Dechangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dechangxian
place:cn-513426,513426,会东县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-513427,513427,宁南县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77966044233531,Ningnanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ningnanxian
place:cn-513428,513428,普格县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8760593978321,Pugexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pugexian
place:cn-513429,513429,布拖县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52132557540167,Butuoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Butuoxian
place:cn-513430,513430,金阳县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B17138311811008,Jinyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinyangxian
place:cn-513431,513431,昭觉县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22487922789088,Zhaojuexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhaojuexian
place:cn-513432,513432,喜德县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41708679829209,Xidexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xidexian
place:cn-513433,513433,冕宁县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B18343080596072,Mianningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mianningxian
place:cn-513434,513434,越西县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-513435,513435,甘洛县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94288996311479,Ganluoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ganluoxian
place:cn-513436,513436,美姑县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B23024603415445,Meiguxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Meiguxian
place:cn-513437,513437,雷波县,county,513400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14406992988019,Leiboxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Leiboxian
place:cn-520000,520000,贵州省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-520100,520100,贵阳市,prefecture,520000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-520102,520102,南明区,county,520100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520103,520103,云岩区,county,520100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520111,520111,花溪区,county,520100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520112,520112,乌当区,county,520100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520113,520113,白云区,county,520100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-520115,520115,观山湖区,county,520100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520121,520121,开阳县,county,520100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B11556589492869,Kaiyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kaiyangxian
place:cn-520122,520122,息烽县,county,520100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-520123,520123,修文县,county,520100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48498559421343,Xiuwenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiuwenxian
place:cn-520181,520181,清镇市,county,520100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B26086965557611,Qingzhenshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingzhenshi
place:cn-520200,520200,六盘水市,prefecture,520000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-520201,520201,钟山区,county,520200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-520203,520203,六枝特区,county,520200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85717439956209,Liuzhitequ,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Liuzhitequ
place:cn-520204,520204,水城区,county,520200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520281,520281,盘州市,county,520200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520300,520300,遵义市,prefecture,520000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-520302,520302,红花岗区,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520303,520303,汇川区,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520304,520304,播州区,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520322,520322,桐梓县,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520323,520323,绥阳县,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B32808280695427,Suiyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Suiyangxian
place:cn-520324,520324,正安县,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56427926968047,Zhenganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhenganxian
place:cn-520325,520325,道真仡佬族苗族自治县,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520326,520326,务川仡佬族苗族自治县,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520327,520327,凤冈县,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92261741327288,Fenggangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fenggangxian
place:cn-520328,520328,湄潭县,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24603325650065,Meitanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Meitanxian
place:cn-520329,520329,余庆县,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94170145998342,Yuqingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuqingxian
place:cn-520330,520330,习水县,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-520381,520381,赤水市,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19549053034507,Chishuishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chishuishi
place:cn-520382,520382,仁怀市,county,520300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520400,520400,安顺市,prefecture,520000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-520402,520402,西秀区,county,520400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520403,520403,平坝区,county,520400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520422,520422,普定县,county,520400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90203022675134,Pudingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pudingxian
place:cn-520423,520423,镇宁布依族苗族自治县,county,520400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36752743694305,Zhenningbuyizumiaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhenningbuyizumiaozuzizhixian
place:cn-520424,520424,关岭布依族苗族自治县,county,520400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94455930416876,Guanlingbuyizumiaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guanlingbuyizumiaozuzizhixian
place:cn-520425,520425,紫云苗族布依族自治县,county,520400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520500,520500,毕节市,prefecture,520000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-520502,520502,七星关区,county,520500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520521,520521,大方县,county,520500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22049627430136,Dafangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dafangxian
place:cn-520523,520523,金沙县,county,520500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62787321894891,Jinshaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinshaxian
place:cn-520524,520524,织金县,county,520500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-520525,520525,纳雍县,county,520500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78387074097744,Nayongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nayongxian
place:cn-520526,520526,威宁彝族回族苗族自治县,county,520500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520527,520527,赫章县,county,520500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24817861610941,Hezhangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hezhangxian
place:cn-520581,520581,黔西市,county,520500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520600,520600,铜仁市,prefecture,520000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-520602,520602,碧江区,county,520600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520603,520603,万山区,county,520600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-520621,520621,江口县,county,520600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4672741734834,Jiangkouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiangkouxian
place:cn-520622,520622,玉屏侗族自治县,county,520600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96170780942388,Yupingdongzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yupingdongzuzizhixian
place:cn-520623,520623,石阡县,county,520600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48582144881856,Shiqianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shiqianxian
place:cn-520624,520624,思南县,county,520600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B42578231580865,Sinanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Sinanxian
place:cn-520625,520625,印江土家族苗族自治县,county,520600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37148110931226,Yinjiangtujiazumiaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yinjiangtujiazumiaozuzizhixian
place:cn-520626,520626,德江县,county,520600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77744883625626,Dejiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dejiangxian
place:cn-520627,520627,沿河土家族自治县,county,520600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62846804466804,Yanhetujiazuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yanhetujiazuzizhixian
place:cn-520628,520628,松桃苗族自治县,county,520600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-522300,522300,黔西南布依族苗族自治州,prefecture,520000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-522301,522301,兴义市,county,522300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B60355247544715,Xingyishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xingyishi
place:cn-522302,522302,兴仁市,county,522300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-522323,522323,普安县,county,522300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B68742327959406,Puanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Puanxian
place:cn-522324,522324,晴隆县,county,522300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97011127170686,Qinglongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qinglongxian
place:cn-522325,522325,贞丰县,county,522300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B44999461452722,Zhenfengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhenfengxian
place:cn-522326,522326,望谟县,county,522300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79123959013748,Wangmoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wangmoxian
place:cn-522327,522327,册亨县,county,522300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94321558510276,Cehengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Cehengxian
place:cn-522328,522328,安龙县,county,522300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5924538173176,Anlongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anlongxian
place:cn-522600,522600,黔东南苗族侗族自治州,prefecture,520000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-522601,522601,凯里市,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B87768884427786,Kailishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kailishi
place:cn-522622,522622,黄平县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51623847556135,Huangpingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huangpingxian
place:cn-522623,522623,施秉县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B89200804760273,Shibingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shibingxian
place:cn-522624,522624,三穗县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59709047766832,Sansuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Sansuixian
place:cn-522625,522625,镇远县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-522626,522626,岑巩县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-522627,522627,天柱县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92521895018250,Tianzhuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tianzhuxian
place:cn-522628,522628,锦屏县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84279406180349,Jinpingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinpingxian
place:cn-522629,522629,剑河县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64582364055404,Jianhexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianhexian
place:cn-522630,522630,台江县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6329139279370,Taijiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Taijiangxian
place:cn-522631,522631,黎平县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36926194183008,Lipingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lipingxian
place:cn-522632,522632,榕江县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19397376083736,Rongjiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Rongjiangxian
place:cn-522633,522633,从江县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1299641415779,Congjiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Congjiangxian
place:cn-522634,522634,雷山县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91882570901011,Leishanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Leishanxian
place:cn-522635,522635,麻江县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B42882807490771,Majiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Majiangxian
place:cn-522636,522636,丹寨县,county,522600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B10784646999249,Danzhaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Danzhaixian
place:cn-522700,522700,黔南布依族苗族自治州,prefecture,520000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-522701,522701,都匀市,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-522702,522702,福泉市,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-522722,522722,荔波县,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45356467847081,Liboxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Liboxian
place:cn-522723,522723,贵定县,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88416368639582,Guidingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guidingxian
place:cn-522725,522725,瓮安县,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82453745419321,Wenganxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wenganxian
place:cn-522726,522726,独山县,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88460171849955,Dushanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dushanxian
place:cn-522727,522727,平塘县,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94167566409501,Pingtangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingtangxian
place:cn-522728,522728,罗甸县,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B63795012708940,Luodianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luodianxian
place:cn-522729,522729,长顺县,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90007469262038,Changshunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changshunxian
place:cn-522730,522730,龙里县,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61653092439657,Longlixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longlixian
place:cn-522731,522731,惠水县,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65120875351414,Huishuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huishuixian
place:cn-522732,522732,三都水族自治县,county,522700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530000,530000,云南省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-530100,530100,昆明市,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-530102,530102,五华区,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530103,530103,盘龙区,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530111,530111,官渡区,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530112,530112,西山区,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-530113,530113,东川区,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530114,530114,呈贡区,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530115,530115,晋宁区,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530124,530124,富民县,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4164401595365,Fuminxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fuminxian
place:cn-530125,530125,宜良县,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-530126,530126,石林彝族自治县,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530127,530127,嵩明县,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12101736585739,Songmingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Songmingxian
place:cn-530128,530128,禄劝彝族苗族自治县,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2391404383372,Luquanyizumiaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luquanyizumiaozuzizhixian
place:cn-530129,530129,寻甸回族彝族自治县,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B18732774826052,Xundianhuizuyizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xundianhuizuyizuzizhixian
place:cn-530181,530181,安宁市,county,530100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530300,530300,曲靖市,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-530302,530302,麒麟区,county,530300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530303,530303,沾益区,county,530300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530304,530304,马龙区,county,530300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530322,530322,陆良县,county,530300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59271898684947,Luliangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luliangxian
place:cn-530323,530323,师宗县,county,530300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88435317014830,Shizongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shizongxian
place:cn-530324,530324,罗平县,county,530300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93143295309052,Luopingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luopingxian
place:cn-530325,530325,富源县,county,530300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-530326,530326,会泽县,county,530300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530381,530381,宣威市,county,530300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78997448672423,Xuanweishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xuanweishi
place:cn-530400,530400,玉溪市,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-530402,530402,红塔区,county,530400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530403,530403,江川区,county,530400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530423,530423,通海县,county,530400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86074376465100,Tonghaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tonghaixian
place:cn-530424,530424,华宁县,county,530400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85094967299324,Huaningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huaningxian
place:cn-530425,530425,易门县,county,530400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8159394298452,Yimenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yimenxian
place:cn-530426,530426,峨山彝族自治县,county,530400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530427,530427,新平彝族傣族自治县,county,530400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530428,530428,元江哈尼族彝族傣族自治县,county,530400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530481,530481,澄江市,county,530400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530500,530500,保山市,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-530502,530502,隆阳区,county,530500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530521,530521,施甸县,county,530500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B44605138871216,Shidianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shidianxian
place:cn-530523,530523,龙陵县,county,530500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20068359050292,Longlingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longlingxian
place:cn-530524,530524,昌宁县,county,530500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-530581,530581,腾冲市,county,530500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530600,530600,昭通市,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-530602,530602,昭阳区,county,530600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530621,530621,鲁甸县,county,530600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530622,530622,巧家县,county,530600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12551067010404,Qiaojiaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qiaojiaxian
place:cn-530623,530623,盐津县,county,530600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-530624,530624,大关县,county,530600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83580863536590,Daguanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Daguanxian
place:cn-530625,530625,永善县,county,530600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2220262487318,Yongshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongshanxian
place:cn-530626,530626,绥江县,county,530600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B67045134559909,Suijiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Suijiangxian
place:cn-530627,530627,镇雄县,county,530600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38849967553627,Zhenxiongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhenxiongxian
place:cn-530628,530628,彝良县,county,530600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-530629,530629,威信县,county,530600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75800233864805,Weixinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Weixinxian
place:cn-530681,530681,水富市,county,530600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530700,530700,丽江市,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-530702,530702,古城区,county,530700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530721,530721,玉龙纳西族自治县,county,530700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530722,530722,永胜县,county,530700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B68839922899584,Yongshengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongshengxian
place:cn-530723,530723,华坪县,county,530700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22335925234280,Huapingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huapingxian
place:cn-530724,530724,宁蒗彝族自治县,county,530700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B30286604176549,Ninglangyizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ninglangyizuzizhixian
place:cn-530800,530800,普洱市,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-530802,530802,思茅区,county,530800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530821,530821,宁洱哈尼族彝族自治县,county,530800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530822,530822,墨江哈尼族自治县,county,530800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B27319073760374,Mojianghanizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mojianghanizuzizhixian
place:cn-530823,530823,景东彝族自治县,county,530800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79618073561058,Jingdongyizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jingdongyizuzizhixian
place:cn-530824,530824,景谷傣族彝族自治县,county,530800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530825,530825,镇沅彝族哈尼族拉祜族自治县,county,530800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530826,530826,江城哈尼族彝族自治县,county,530800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530827,530827,孟连傣族拉祜族佤族自治县,county,530800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530828,530828,澜沧拉祜族自治县,county,530800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530829,530829,西盟佤族自治县,county,530800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6695014317296,Ximengwazuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ximengwazuzizhixian
place:cn-530900,530900,临沧市,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-530902,530902,临翔区,county,530900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530921,530921,凤庆县,county,530900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47061516045781,Fengqingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fengqingxian
place:cn-530922,530922,云县,county,530900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-530923,530923,永德县,county,530900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B80143057039236,Yongdexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongdexian
place:cn-530924,530924,镇康县,county,530900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52291018073366,Zhenkangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhenkangxian
place:cn-530925,530925,双江拉祜族佤族布朗族傣族自治县,county,530900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530926,530926,耿马傣族佤族自治县,county,530900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-530927,530927,沧源佤族自治县,county,530900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-532300,532300,楚雄彝族自治州,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-532301,532301,楚雄市,county,532300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B28161848184637,Chuxiongshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chuxiongshi
place:cn-532302,532302,禄丰市,county,532300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-532322,532322,双柏县,county,532300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-532323,532323,牟定县,county,532300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-532324,532324,南华县,county,532300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82247440115910,Nanhuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanhuaxian
place:cn-532325,532325,姚安县,county,532300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91193681213214,Yaoanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yaoanxian
place:cn-532326,532326,大姚县,county,532300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35995479752580,Dayaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dayaoxian
place:cn-532327,532327,永仁县,county,532300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70862003450538,Yongrenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongrenxian
place:cn-532328,532328,元谋县,county,532300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90497026616955,Yuanmouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuanmouxian
place:cn-532329,532329,武定县,county,532300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98126080028610,Wudingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wudingxian
place:cn-532500,532500,红河哈尼族彝族自治州,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-532501,532501,个旧市,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B42027013653658,Gejiushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gejiushi
place:cn-532502,532502,开远市,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-532503,532503,蒙自市,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-532504,532504,弥勒市,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-532523,532523,屏边苗族自治县,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3395613846237,Pingbianmiaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingbianmiaozuzizhixian
place:cn-532524,532524,建水县,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B68484553596353,Jianshuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianshuixian
place:cn-532525,532525,石屏县,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51665073570281,Shipingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shipingxian
place:cn-532527,532527,泸西县,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-532528,532528,元阳县,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-532529,532529,红河县,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B32703931530540,Honghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Honghexian
place:cn-532530,532530,金平苗族瑶族傣族自治县,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-532531,532531,绿春县,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-532532,532532,河口瑶族自治县,county,532500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29668080933041,Hekouyaozuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hekouyaozuzizhixian
place:cn-532600,532600,文山壮族苗族自治州,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-532601,532601,文山市,county,532600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-532622,532622,砚山县,county,532600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-532623,532623,西畴县,county,532600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B68348636009640,Xichouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xichouxian
place:cn-532624,532624,麻栗坡县,county,532600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43817460377390,Malipoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Malipoxian
place:cn-532625,532625,马关县,county,532600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B76703841753402,Maguanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Maguanxian
place:cn-532626,532626,丘北县,county,532600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3143049294932,Qiubeixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qiubeixian
place:cn-532627,532627,广南县,county,532600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B68781805037856,Guangnanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guangnanxian
place:cn-532628,532628,富宁县,county,532600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-532800,532800,西双版纳傣族自治州,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-532801,532801,景洪市,county,532800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39835801597087,Jinghongshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinghongshi
place:cn-532822,532822,勐海县,county,532800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3387618125304,Menghaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Menghaixian
place:cn-532823,532823,勐腊县,county,532800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56639900099930,Menglaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Menglaxian
place:cn-532900,532900,大理白族自治州,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-532901,532901,大理市,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B67996311980800,Dalishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dalishi
place:cn-532922,532922,漾濞彝族自治县,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64318372640082,Yangbiyizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yangbiyizuzizhixian
place:cn-532923,532923,祥云县,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-532924,532924,宾川县,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65746809858679,Binchuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Binchuanxian
place:cn-532925,532925,弥渡县,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9442373722968,Miduxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Miduxian
place:cn-532926,532926,南涧彝族自治县,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73247585333625,Nanjianyizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanjianyizuzizhixian
place:cn-532927,532927,巍山彝族回族自治县,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62510741734736,Weishanyizuhuizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Weishanyizuhuizuzizhixian
place:cn-532928,532928,永平县,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3509155604321,Yongpingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongpingxian
place:cn-532929,532929,云龙县,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14438310223406,Yunlongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yunlongxian
place:cn-532930,532930,洱源县,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71842438577208,Eryuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Eryuanxian
place:cn-532931,532931,剑川县,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43766801647732,Jianchuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianchuanxian
place:cn-532932,532932,鹤庆县,county,532900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57531147940324,Heqingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Heqingxian
place:cn-533100,533100,德宏傣族景颇族自治州,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-533102,533102,瑞丽市,county,533100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45889256371362,Ruilishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ruilishi
place:cn-533103,533103,芒市,county,533100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-533122,533122,梁河县,county,533100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85492016083287,Lianghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lianghexian
place:cn-533123,533123,盈江县,county,533100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B59976310203554,Yingjiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yingjiangxian
place:cn-533124,533124,陇川县,county,533100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-533300,533300,怒江傈僳族自治州,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-533301,533301,泸水市,county,533300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-533323,533323,福贡县,county,533300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93044966780229,Fugongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fugongxian
place:cn-533324,533324,贡山独龙族怒族自治县,county,533300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78440526317116,Gongshandulongzunuzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gongshandulongzunuzuzizhixian
place:cn-533325,533325,兰坪白族普米族自治县,county,533300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-533400,533400,迪庆藏族自治州,prefecture,530000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-533401,533401,香格里拉市,county,533400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-533422,533422,德钦县,county,533400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B46040402463359,Deqinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Deqinxian
place:cn-533423,533423,维西傈僳族自治县,county,533400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540000,540000,西藏自治区,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-540100,540100,拉萨市,prefecture,540000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-540102,540102,城关区,county,540100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-540103,540103,堆龙德庆区,county,540100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540104,540104,达孜区,county,540100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540121,540121,林周县,county,540100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78826988472702,Linzhouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linzhouxian
place:cn-540122,540122,当雄县,county,540100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92745428106149,Dangxiongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dangxiongxian
place:cn-540123,540123,尼木县,county,540100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37647072731744,Nimuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nimuxian
place:cn-540124,540124,曲水县,county,540100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97774361973577,Qushuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qushuixian
place:cn-540127,540127,墨竹工卡县,county,540100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84422067355730,Mozhugongkaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mozhugongkaxian
place:cn-540200,540200,日喀则市,prefecture,540000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-540202,540202,桑珠孜区,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540221,540221,南木林县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96725844554017,Nanmulinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nanmulinxian
place:cn-540222,540222,江孜县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B15600731123597,Jiangzixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiangzixian
place:cn-540223,540223,定日县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85829605603518,Dingrixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dingrixian
place:cn-540224,540224,萨迦县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540225,540225,拉孜县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540226,540226,昂仁县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65672804485103,Angrenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Angrenxian
place:cn-540227,540227,谢通门县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77255763529444,Xietongmenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xietongmenxian
place:cn-540228,540228,白朗县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6295386894588,Bailangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Bailangxian
place:cn-540229,540229,仁布县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B60603323920420,Renbuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Renbuxian
place:cn-540230,540230,康马县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34200925065544,Kangmaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kangmaxian
place:cn-540231,540231,定结县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14909228153998,Dingjiexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dingjiexian
place:cn-540232,540232,仲巴县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B6174039490369,Zhongbaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhongbaxian
place:cn-540233,540233,亚东县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90193244066864,Yadongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yadongxian
place:cn-540234,540234,吉隆县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21978106228737,Jilongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jilongxian
place:cn-540235,540235,聂拉木县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B90481436303184,Nielamuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nielamuxian
place:cn-540236,540236,萨嘎县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540237,540237,岗巴县,county,540200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55481255682008,Gangbaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gangbaxian
place:cn-540300,540300,昌都市,prefecture,540000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-540302,540302,卡若区,county,540300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540321,540321,江达县,county,540300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52005472318098,Jiangdaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiangdaxian
place:cn-540322,540322,贡觉县,county,540300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B44606538982234,Gongjuexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gongjuexian
place:cn-540323,540323,类乌齐县,county,540300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5689793003351,Leiwuqixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Leiwuqixian
place:cn-540324,540324,丁青县,county,540300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83738568792934,Dingqingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dingqingxian
place:cn-540325,540325,察雅县,county,540300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8009329380569,Chayaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chayaxian
place:cn-540326,540326,八宿县,county,540300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540327,540327,左贡县,county,540300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35969404681362,Zuogongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zuogongxian
place:cn-540328,540328,芒康县,county,540300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540329,540329,洛隆县,county,540300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52191699830664,Luolongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luolongxian
place:cn-540330,540330,边坝县,county,540300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50538270905009,Bianbaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Bianbaxian
place:cn-540400,540400,林芝市,prefecture,540000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-540402,540402,巴宜区,county,540400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540421,540421,工布江达县,county,540400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48716756088906,Gongbujiangdaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gongbujiangdaxian
place:cn-540423,540423,墨脱县,county,540400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93894123088488,Motuoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Motuoxian
place:cn-540424,540424,波密县,county,540400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96624399177304,Bomixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Bomixian
place:cn-540425,540425,察隅县,county,540400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56802851821394,Chayuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chayuxian
place:cn-540426,540426,朗县,county,540400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B76051644450765,Langxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Langxian
place:cn-540481,540481,米林市,county,540400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540500,540500,山南市,prefecture,540000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-540502,540502,乃东区,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540521,540521,扎囊县,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540522,540522,贡嘎县,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65816436052393,Gonggaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gonggaxian
place:cn-540523,540523,桑日县,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540524,540524,琼结县,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B16943094958714,Qiongjiexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qiongjiexian
place:cn-540525,540525,曲松县,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540526,540526,措美县,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3618807664758,Cuomeixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Cuomeixian
place:cn-540527,540527,洛扎县,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96884118594341,Luozhaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luozhaxian
place:cn-540528,540528,加查县,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540529,540529,隆子县,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540531,540531,浪卡子县,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540581,540581,错那市,county,540500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540600,540600,那曲市,prefecture,540000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-540602,540602,色尼区,county,540600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540621,540621,嘉黎县,county,540600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-540622,540622,比如县,county,540600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39613098673176,Biruxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Biruxian
place:cn-540623,540623,聂荣县,county,540600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5554348593036,Nierongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nierongxian
place:cn-540624,540624,安多县,county,540600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B80028860672410,Anduoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Anduoxian
place:cn-540625,540625,申扎县,county,540600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79550049615002,Shenzhaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shenzhaxian
place:cn-540626,540626,索县,county,540600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86280163600556,Suoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Suoxian
place:cn-540627,540627,班戈县,county,540600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77496833870125,Bangexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Bangexian
place:cn-540628,540628,巴青县,county,540600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B23491969357778,Baqingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baqingxian
place:cn-540629,540629,尼玛县,county,540600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34809223012088,Nimaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nimaxian
place:cn-540630,540630,双湖县,county,540600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-542500,542500,阿里地区,prefecture,540000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-542521,542521,普兰县,county,542500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92038059893443,Pulanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pulanxian
place:cn-542522,542522,札达县,county,542500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88790719723390,Zhadaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhadaxian
place:cn-542523,542523,噶尔县,county,542500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-542524,542524,日土县,county,542500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19431539171013,Rituxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Rituxian
place:cn-542525,542525,革吉县,county,542500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93479592508554,Gejixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gejixian
place:cn-542526,542526,改则县,county,542500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48907401127116,Gaizexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaizexian
place:cn-542527,542527,措勤县,county,542500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B83516810802653,Cuoqinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Cuoqinxian
place:cn-610000,610000,陕西省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-610100,610100,西安市,prefecture,610000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-610102,610102,新城区,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610103,610103,碑林区,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610104,610104,莲湖区,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610111,610111,灞桥区,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610112,610112,未央区,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610113,610113,雁塔区,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610114,610114,阎良区,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610115,610115,临潼区,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610116,610116,长安区,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610117,610117,高陵区,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610118,610118,鄠邑区,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610122,610122,蓝田县,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B38180257818591,Lantianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lantianxian
place:cn-610124,610124,周至县,county,610100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56797836743871,Zhouzhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhouzhixian
place:cn-610200,610200,铜川市,prefecture,610000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-610202,610202,王益区,county,610200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610203,610203,印台区,county,610200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610204,610204,耀州区,county,610200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610222,610222,宜君县,county,610200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93431824249161,Yijunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yijunxian
place:cn-610300,610300,宝鸡市,prefecture,610000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-610302,610302,渭滨区,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610303,610303,金台区,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610304,610304,陈仓区,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610305,610305,凤翔区,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610323,610323,岐山县,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-610324,610324,扶风县,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22628063668790,Fufengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fufengxian
place:cn-610326,610326,眉县,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B63498604751121,Meixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Meixian
place:cn-610327,610327,陇县,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92079526789540,Longxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longxian
place:cn-610328,610328,千阳县,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21304278263440,Qianyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qianyangxian
place:cn-610329,610329,麟游县,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88494332174359,Linyouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linyouxian
place:cn-610330,610330,凤县,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610331,610331,太白县,county,610300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4205897347371,Taibaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Taibaixian
place:cn-610400,610400,咸阳市,prefecture,610000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-610402,610402,秦都区,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610403,610403,杨陵区,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610404,610404,渭城区,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610422,610422,三原县,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610423,610423,泾阳县,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B58152327372457,Jingyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jingyangxian
place:cn-610424,610424,乾县,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12916935567443,Qianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qianxian
place:cn-610425,610425,礼泉县,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B46388356962178,Liquanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Liquanxian
place:cn-610426,610426,永寿县,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48561735589283,Yongshouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongshouxian
place:cn-610428,610428,长武县,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-610429,610429,旬邑县,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19698727811595,Xunyixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xunyixian
place:cn-610430,610430,淳化县,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52362990740346,Chunhuaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chunhuaxian
place:cn-610431,610431,武功县,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9498036475208,Wugongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wugongxian
place:cn-610481,610481,兴平市,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4593026548260,Xingpingshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xingpingshi
place:cn-610482,610482,彬州市,county,610400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43701500747082,Binzhoushi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Binzhoushi
place:cn-610500,610500,渭南市,prefecture,610000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-610502,610502,临渭区,county,610500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610503,610503,华州区,county,610500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610522,610522,潼关县,county,610500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B87520506331867,Tongguanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tongguanxian
place:cn-610523,610523,大荔县,county,610500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B10026721053834,Dalixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dalixian
place:cn-610524,610524,合阳县,county,610500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25141942167639,Heyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Heyangxian
place:cn-610525,610525,澄城县,county,610500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B16772724879257,Chengchengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chengchengxian
place:cn-610526,610526,蒲城县,county,610500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610527,610527,白水县,county,610500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B15896822448675,Baishuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baishuixian
place:cn-610528,610528,富平县,county,610500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610581,610581,韩城市,county,610500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B15408269430062,Hanchengshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hanchengshi
place:cn-610582,610582,华阴市,county,610500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94924971127683,Huayinshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huayinshi
place:cn-610600,610600,延安市,prefecture,610000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-610602,610602,宝塔区,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610603,610603,安塞区,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610621,610621,延长县,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B53870940672933,Yanchangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yanchangxian
place:cn-610622,610622,延川县,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12112577569162,Yanchuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yanchuanxian
place:cn-610625,610625,志丹县,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25721670330334,Zhidanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhidanxian
place:cn-610626,610626,吴起县,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66160899159190,Wuqixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuqixian
place:cn-610627,610627,甘泉县,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29907680476951,Ganquanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ganquanxian
place:cn-610628,610628,富县,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51213205937459,Fuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fuxian
place:cn-610629,610629,洛川县,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21944814919046,Luochuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luochuanxian
place:cn-610630,610630,宜川县,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610631,610631,黄龙县,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75982784014179,Huanglongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huanglongxian
place:cn-610632,610632,黄陵县,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B69590886182052,Huanglingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huanglingxian
place:cn-610681,610681,子长市,county,610600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610700,610700,汉中市,prefecture,610000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-610702,610702,汉台区,county,610700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610703,610703,南郑区,county,610700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610722,610722,城固县,county,610700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21017336593321,Chengguxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chengguxian
place:cn-610723,610723,洋县,county,610700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79667176854189,Yangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yangxian
place:cn-610724,610724,西乡县,county,610700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86681645698322,Xixiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xixiangxian
place:cn-610725,610725,勉县,county,610700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B29254833777525,Mianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mianxian
place:cn-610726,610726,宁强县,county,610700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71565140270336,Ningqiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ningqiangxian
place:cn-610727,610727,略阳县,county,610700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610728,610728,镇巴县,county,610700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34523810528391,Zhenbaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhenbaxian
place:cn-610729,610729,留坝县,county,610700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71712934051492,Liubaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Liubaxian
place:cn-610730,610730,佛坪县,county,610700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21494080964020,Fopingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fopingxian
place:cn-610800,610800,榆林市,prefecture,610000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-610802,610802,榆阳区,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610803,610803,横山区,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610822,610822,府谷县,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92543718728466,Fuguxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fuguxian
place:cn-610824,610824,靖边县,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25631219939186,Jingbianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jingbianxian
place:cn-610825,610825,定边县,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610826,610826,绥德县,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75774687226557,Suidexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Suidexian
place:cn-610827,610827,米脂县,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B56546823889197,Mizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Mizhixian
place:cn-610828,610828,佳县,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610829,610829,吴堡县,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B32624511377382,Wubaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wubaoxian
place:cn-610830,610830,清涧县,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50263043640706,Qingjianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingjianxian
place:cn-610831,610831,子洲县,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65012922952769,Zizhouxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zizhouxian
place:cn-610881,610881,神木市,county,610800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610900,610900,安康市,prefecture,610000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-610902,610902,汉滨区,county,610900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610921,610921,汉阴县,county,610900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B15592299634658,Hanyinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hanyinxian
place:cn-610922,610922,石泉县,county,610900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73682377470814,Shiquanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shiquanxian
place:cn-610923,610923,宁陕县,county,610900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B68037434012837,Ningshanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ningshanxian
place:cn-610924,610924,紫阳县,county,610900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-610925,610925,岚皋县,county,610900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B76880456470909,Langaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Langaoxian
place:cn-610926,610926,平利县,county,610900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B99126402028408,Pinglixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pinglixian
place:cn-610927,610927,镇坪县,county,610900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-610929,610929,白河县,county,610900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B44985225082096,Baihexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baihexian
place:cn-610981,610981,旬阳市,county,610900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-611000,611000,商洛市,prefecture,610000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-611002,611002,商州区,county,611000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-611021,611021,洛南县,county,611000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B53979328510347,Luonanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luonanxian
place:cn-611022,611022,丹凤县,county,611000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B16991484935868,Danfengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Danfengxian
place:cn-611023,611023,商南县,county,611000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4986086464302,Shangnanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shangnanxian
place:cn-611024,611024,山阳县,county,611000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95708104869607,Shanyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shanyangxian
place:cn-611025,611025,镇安县,county,611000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91446059581465,Zhenanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhenanxian
place:cn-611026,611026,柞水县,county,611000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620000,620000,甘肃省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-620100,620100,兰州市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-620102,620102,城关区,county,620100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-620103,620103,七里河区,county,620100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620104,620104,西固区,county,620100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620105,620105,安宁区,county,620100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620111,620111,红古区,county,620100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620121,620121,永登县,county,620100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B40720204229396,Yongdengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongdengxian
place:cn-620122,620122,皋兰县,county,620100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B33312172242221,Gaolanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaolanxian
place:cn-620123,620123,榆中县,county,620100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B10936165440282,Yuzhongxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuzhongxian
place:cn-620200,620200,嘉峪关市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-620300,620300,金昌市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-620302,620302,金川区,county,620300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620321,620321,永昌县,county,620300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B7169802156044,Yongchangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yongchangxian
place:cn-620400,620400,白银市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-620402,620402,白银区,county,620400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620403,620403,平川区,county,620400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620421,620421,靖远县,county,620400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-620422,620422,会宁县,county,620400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98618025626622,Huiningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huiningxian
place:cn-620423,620423,景泰县,county,620400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B76908318938169,Jingtaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jingtaixian
place:cn-620500,620500,天水市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-620502,620502,秦州区,county,620500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620503,620503,麦积区,county,620500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620521,620521,清水县,county,620500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620522,620522,秦安县,county,620500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31949907160325,Qinanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qinanxian
place:cn-620523,620523,甘谷县,county,620500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79906989503311,Ganguxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ganguxian
place:cn-620524,620524,武山县,county,620500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-620525,620525,张家川回族自治县,county,620500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48882261556189,Zhangjiachuanhuizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhangjiachuanhuizuzizhixian
place:cn-620600,620600,武威市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-620602,620602,凉州区,county,620600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620621,620621,民勤县,county,620600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4224609825928,Minqinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Minqinxian
place:cn-620622,620622,古浪县,county,620600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51562107934382,Gulangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gulangxian
place:cn-620623,620623,天祝藏族自治县,county,620600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620700,620700,张掖市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-620702,620702,甘州区,county,620700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620721,620721,肃南裕固族自治县,county,620700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620722,620722,民乐县,county,620700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620723,620723,临泽县,county,620700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620724,620724,高台县,county,620700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9906330446549,Gaotaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gaotaixian
place:cn-620725,620725,山丹县,county,620700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B57895584648744,Shandanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shandanxian
place:cn-620800,620800,平凉市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-620802,620802,崆峒区,county,620800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620821,620821,泾川县,county,620800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B86867511224331,Jingchuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jingchuanxian
place:cn-620822,620822,灵台县,county,620800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70377926518381,Lingtaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lingtaixian
place:cn-620823,620823,崇信县,county,620800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B67184512053973,Chongxinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chongxinxian
place:cn-620825,620825,庄浪县,county,620800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B80752541263523,Zhuanglangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhuanglangxian
place:cn-620826,620826,静宁县,county,620800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78238358553110,Jingningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jingningxian
place:cn-620881,620881,华亭市,county,620800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620900,620900,酒泉市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-620902,620902,肃州区,county,620900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620921,620921,金塔县,county,620900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94963015642922,Jintaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jintaxian
place:cn-620922,620922,瓜州县,county,620900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620923,620923,肃北蒙古族自治县,county,620900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620924,620924,阿克塞哈萨克族自治县,county,620900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-620981,620981,玉门市,county,620900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51869072480916,Yumenshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yumenshi
place:cn-620982,620982,敦煌市,county,620900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B69912313660845,Dunhuangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dunhuangshi
place:cn-621000,621000,庆阳市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-621002,621002,西峰区,county,621000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-621021,621021,庆城县,county,621000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-621022,621022,环县,county,621000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B25257392952717,Huanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huanxian
place:cn-621023,621023,华池县,county,621000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B7825306449652,Huachixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huachixian
place:cn-621024,621024,合水县,county,621000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B62674804488136,Heshuixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Heshuixian
place:cn-621025,621025,正宁县,county,621000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B72728598804297,Zhengningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhengningxian
place:cn-621026,621026,宁县,county,621000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39472644158112,Ningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ningxian
place:cn-621027,621027,镇原县,county,621000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-621100,621100,定西市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-621102,621102,安定区,county,621100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-621121,621121,通渭县,county,621100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73905803657982,Tongweixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tongweixian
place:cn-621122,621122,陇西县,county,621100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B4748268803640,Longxixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longxixian
place:cn-621123,621123,渭源县,county,621100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-621124,621124,临洮县,county,621100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74571257547608,Lintaoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lintaoxian
place:cn-621125,621125,漳县,county,621100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61286288933568,Zhangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhangxian
place:cn-621126,621126,岷县,county,621100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98923243392304,Minxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Minxian
place:cn-621200,621200,陇南市,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-621202,621202,武都区,county,621200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-621221,621221,成县,county,621200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-621222,621222,文县,county,621200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-621223,621223,宕昌县,county,621200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-621224,621224,康县,county,621200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31370918331145,Kangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kangxian
place:cn-621225,621225,西和县,county,621200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-621226,621226,礼县,county,621200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-621227,621227,徽县,county,621200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64527630880164,Huixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huixian
place:cn-621228,621228,两当县,county,621200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1478047351652,Liangdangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Liangdangxian
place:cn-622900,622900,临夏回族自治州,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-622901,622901,临夏市,county,622900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B39104298381336,Linxiashi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linxiashi
place:cn-622921,622921,临夏县,county,622900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B72233816478895,Linxiaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Linxiaxian
place:cn-622922,622922,康乐县,county,622900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B31388311783220,Kanglexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kanglexian
place:cn-622923,622923,永靖县,county,622900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-622924,622924,广河县,county,622900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21140810975585,Guanghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guanghexian
place:cn-622925,622925,和政县,county,622900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9456126942833,Hezhengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hezhengxian
place:cn-622926,622926,东乡族自治县,county,622900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95018063436847,Dongxiangzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Dongxiangzuzizhixian
place:cn-622927,622927,积石山保安族东乡族撒拉族自治县,county,622900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93202836369350,Jishishanbaoanzudongxiangzusalazuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jishishanbaoanzudongxiangzusalazuzizhixian
place:cn-623000,623000,甘南藏族自治州,prefecture,620000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-623001,623001,合作市,county,623000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-623021,623021,临潭县,county,623000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70289562778165,Lintanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Lintanxian
place:cn-623022,623022,卓尼县,county,623000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-623023,623023,舟曲县,county,623000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B93415765625308,Zhouquxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhouquxian
place:cn-623024,623024,迭部县,county,623000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B92362451134191,Diebuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Diebuxian
place:cn-623025,623025,玛曲县,county,623000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54456354200671,Maquxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Maquxian
place:cn-623026,623026,碌曲县,county,623000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B45590172348287,Luquxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luquxian
place:cn-623027,623027,夏河县,county,623000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84967100530061,Xiahexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xiahexian
place:cn-630000,630000,青海省,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-630100,630100,西宁市,prefecture,630000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-630102,630102,城东区,county,630100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-630103,630103,城中区,county,630100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-630104,630104,城西区,county,630100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-630105,630105,城北区,county,630100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-630106,630106,湟中区,county,630100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-630121,630121,大通回族土族自治县,county,630100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12680287585482,Datonghuizutuzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Datonghuizutuzuzizhixian
place:cn-630123,630123,湟源县,county,630100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B75021358121292,Huangyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huangyuanxian
place:cn-630200,630200,海东市,prefecture,630000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-630202,630202,乐都区,county,630200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-630203,630203,平安区,county,630200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-630222,630222,民和回族土族自治县,county,630200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36383935837338,Minhehuizutuzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Minhehuizutuzuzizhixian
place:cn-630223,630223,互助土族自治县,county,630200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B41190012362593,Huzhutuzuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huzhutuzuzizhixian
place:cn-630224,630224,化隆回族自治县,county,630200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B64856383532767,Hualonghuizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hualonghuizuzizhixian
place:cn-630225,630225,循化撒拉族自治县,county,630200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B74412727274506,Xunhuasalazuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xunhuasalazuzizhixian
place:cn-632200,632200,海北藏族自治州,prefecture,630000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-632221,632221,门源回族自治县,county,632200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50621998812160,Menyuanhuizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Menyuanhuizuzizhixian
place:cn-632222,632222,祁连县,county,632200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B88619993156988,Qilianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qilianxian
place:cn-632223,632223,海晏县,county,632200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-632224,632224,刚察县,county,632200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65042092306901,Gangchaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gangchaxian
place:cn-632300,632300,黄南藏族自治州,prefecture,630000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-632301,632301,同仁市,county,632300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95161944311697,Tongrenshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tongrenshi
place:cn-632322,632322,尖扎县,county,632300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B71786988816730,Jianzhaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jianzhaxian
place:cn-632323,632323,泽库县,county,632300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98267999500175,Zekuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zekuxian
place:cn-632324,632324,河南蒙古族自治县,county,632300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-632500,632500,海南藏族自治州,prefecture,630000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-632521,632521,共和县,county,632500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B58957248362912,Gonghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gonghexian
place:cn-632522,632522,同德县,county,632500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73285144447377,Tongdexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tongdexian
place:cn-632523,632523,贵德县,county,632500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B8640595389907,Guidexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guidexian
place:cn-632524,632524,兴海县,county,632500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B81098989654744,Xinghaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinghaixian
place:cn-632525,632525,贵南县,county,632500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54009314236158,Guinanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Guinanxian
place:cn-632600,632600,果洛藏族自治州,prefecture,630000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-632621,632621,玛沁县,county,632600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B82919928587081,Maqinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Maqinxian
place:cn-632622,632622,班玛县,county,632600,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-632623,632623,甘德县,county,632600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1787117911325,Gandexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gandexian
place:cn-632624,632624,达日县,county,632600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B28481452848090,Darixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Darixian
place:cn-632625,632625,久治县,county,632600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2182407224263,Jiuzhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiuzhixian
place:cn-632626,632626,玛多县,county,632600,modood@2.7.0,mca-2024,2023,2024,2017,17275852B66695118162266,Maduoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Maduoxian
place:cn-632700,632700,玉树藏族自治州,prefecture,630000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-632701,632701,玉树市,county,632700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-632722,632722,杂多县,county,632700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94078824919955,Zaduoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zaduoxian
place:cn-632723,632723,称多县,county,632700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B27939254726366,Chengduoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Chengduoxian
place:cn-632724,632724,治多县,county,632700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B13951895453383,Zhiduoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhiduoxian
place:cn-632725,632725,囊谦县,county,632700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B24277287807877,Nangqianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nangqianxian
place:cn-632726,632726,曲麻莱县,county,632700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B19636254999944,Qumalaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qumalaixian
place:cn-632800,632800,海西蒙古族藏族自治州,prefecture,630000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-632801,632801,格尔木市,county,632800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-632802,632802,德令哈市,county,632800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B98939713320160,Delinghashi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Delinghashi
place:cn-632803,632803,茫崖市,county,632800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-632821,632821,乌兰县,county,632800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14401300973090,Wulanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wulanxian
place:cn-632822,632822,都兰县,county,632800,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-632823,632823,天峻县,county,632800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96460038154485,Tianjunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tianjunxian
place:cn-640000,640000,宁夏回族自治区,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-640100,640100,银川市,prefecture,640000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-640104,640104,兴庆区,county,640100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-640105,640105,西夏区,county,640100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-640106,640106,金凤区,county,640100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-640121,640121,永宁县,county,640100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 shapeName 重名，拒绝匹配
place:cn-640122,640122,贺兰县,county,640100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1612458148205,Helanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Helanxian
place:cn-640181,640181,灵武市,county,640100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-640200,640200,石嘴山市,prefecture,640000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-640202,640202,大武口区,county,640200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-640205,640205,惠农区,county,640200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-640221,640221,平罗县,county,640200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B21760145017790,Pingluoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pingluoxian
place:cn-640300,640300,吴忠市,prefecture,640000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-640302,640302,利通区,county,640300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-640303,640303,红寺堡区,county,640300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-640323,640323,盐池县,county,640300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2020769088678,Yanchixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yanchixian
place:cn-640324,640324,同心县,county,640300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B35220952903738,Tongxinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tongxinxian
place:cn-640381,640381,青铜峡市,county,640300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20312470606875,Qingtongxiashi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qingtongxiashi
place:cn-640400,640400,固原市,prefecture,640000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-640402,640402,原州区,county,640400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-640422,640422,西吉县,county,640400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B54727197684301,Xijixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xijixian
place:cn-640423,640423,隆德县,county,640400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B36745175142601,Longdexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Longdexian
place:cn-640424,640424,泾源县,county,640400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-640425,640425,彭阳县,county,640400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B69089955580579,Pengyangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pengyangxian
place:cn-640500,640500,中卫市,prefecture,640000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-640502,640502,沙坡头区,county,640500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-640521,640521,中宁县,county,640500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B78958916655376,Zhongningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zhongningxian
place:cn-640522,640522,海原县,county,640500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3472329779353,Haiyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Haiyuanxian
place:cn-650000,650000,新疆维吾尔自治区,province,,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-650100,650100,乌鲁木齐市,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-650102,650102,天山区,county,650100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650103,650103,沙依巴克区,county,650100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650104,650104,新市区,county,650100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650105,650105,水磨沟区,county,650100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650106,650106,头屯河区,county,650100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650107,650107,达坂城区,county,650100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650109,650109,米东区,county,650100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650121,650121,乌鲁木齐县,county,650100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B2907360280389,Wulumuqixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wulumuqixian
place:cn-650200,650200,克拉玛依市,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-650202,650202,独山子区,county,650200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650203,650203,克拉玛依区,county,650200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650204,650204,白碱滩区,county,650200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650205,650205,乌尔禾区,county,650200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650400,650400,吐鲁番市,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-650402,650402,高昌区,county,650400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650421,650421,鄯善县,county,650400,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650422,650422,托克逊县,county,650400,modood@2.7.0,mca-2024,2023,2024,2017,17275852B14447575237215,Tuokexunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tuokexunxian
place:cn-650500,650500,哈密市,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-650502,650502,伊州区,county,650500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-650521,650521,巴里坤哈萨克自治县,county,650500,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-650522,650522,伊吾县,county,650500,modood@2.7.0,mca-2024,2023,2024,2017,17275852B50829513875986,Yiwuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yiwuxian
place:cn-652300,652300,昌吉回族自治州,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-652301,652301,昌吉市,county,652300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B11647586732977,Changjishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Changjishi
place:cn-652302,652302,阜康市,county,652300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B55251337801653,Fukangshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fukangshi
place:cn-652323,652323,呼图壁县,county,652300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91248766779193,Hutubixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hutubixian
place:cn-652324,652324,玛纳斯县,county,652300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-652325,652325,奇台县,county,652300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51760047756920,Qitaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qitaixian
place:cn-652327,652327,吉木萨尔县,county,652300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-652328,652328,木垒哈萨克自治县,county,652300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-652700,652700,博尔塔拉蒙古自治州,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-652701,652701,博乐市,county,652700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B51178591084361,Boleshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Boleshi
place:cn-652702,652702,阿拉山口市,county,652700,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-652722,652722,精河县,county,652700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65931377787385,Jinghexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jinghexian
place:cn-652723,652723,温泉县,county,652700,modood@2.7.0,mca-2024,2023,2024,2017,17275852B68969533729005,Wenquanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wenquanxian
place:cn-652800,652800,巴音郭楞蒙古自治州,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-652801,652801,库尔勒市,county,652800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B17496009208379,Kuerleshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kuerleshi
place:cn-652822,652822,轮台县,county,652800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B34916500668662,Luntaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luntaixian
place:cn-652823,652823,尉犁县,county,652800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B79135697753229,Weilixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Weilixian
place:cn-652824,652824,若羌县,county,652800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B47937532060975,Ruoqiangxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Ruoqiangxian
place:cn-652825,652825,且末县,county,652800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94095617750624,Qiemoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Qiemoxian
place:cn-652826,652826,焉耆回族自治县,county,652800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B97695754609424,Yanqihuizuzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yanqihuizuzizhixian
place:cn-652827,652827,和静县,county,652800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B73975880118601,Hejingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hejingxian
place:cn-652828,652828,和硕县,county,652800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B43936626539686,Heshuoxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Heshuoxian
place:cn-652829,652829,博湖县,county,652800,modood@2.7.0,mca-2024,2023,2024,2017,17275852B175268982459,Bohuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Bohuxian
place:cn-652900,652900,阿克苏地区,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-652901,652901,阿克苏市,county,652900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-652902,652902,库车市,county,652900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-652922,652922,温宿县,county,652900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-652924,652924,沙雅县,county,652900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B53133838096937,Shayaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shayaxian
place:cn-652925,652925,新和县,county,652900,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-652926,652926,拜城县,county,652900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B70115812248648,Baichengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Baichengxian
place:cn-652927,652927,乌什县,county,652900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B96647560142369,Wushenxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wushenxian
place:cn-652928,652928,阿瓦提县,county,652900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B12083798266563,Awatixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Awatixian
place:cn-652929,652929,柯坪县,county,652900,modood@2.7.0,mca-2024,2023,2024,2017,17275852B87724179019272,Kepingxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kepingxian
place:cn-653000,653000,克孜勒苏柯尔克孜自治州,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-653001,653001,阿图什市,county,653000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B69139155184623,Atushenshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Atushenshi
place:cn-653022,653022,阿克陶县,county,653000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-653023,653023,阿合奇县,county,653000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1331930628057,Aheqixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Aheqixian
place:cn-653024,653024,乌恰县,county,653000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B52793743110999,Wuqiaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Wuqiaxian
place:cn-653100,653100,喀什地区,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-653101,653101,喀什市,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-653121,653121,疏附县,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85415819267910,Shufuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shufuxian
place:cn-653122,653122,疏勒县,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5317010680928,Shulexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shulexian
place:cn-653123,653123,英吉沙县,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B67319304369245,Yingjishaxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yingjishaxian
place:cn-653124,653124,泽普县,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B95552643284070,Zepuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Zepuxian
place:cn-653125,653125,莎车县,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77510638235800,Shachexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Shachexian
place:cn-653126,653126,叶城县,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B17844458275319,Yechengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yechengxian
place:cn-653127,653127,麦盖提县,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B77396495386075,Maigaitixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Maigaitixian
place:cn-653128,653128,岳普湖县,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B84983521751099,Yuepuhuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuepuhuxian
place:cn-653129,653129,伽师县,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5416940635824,Jiashixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jiashixian
place:cn-653130,653130,巴楚县,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1462759834152,Bachuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Bachuxian
place:cn-653131,653131,塔什库尔干塔吉克自治县,county,653100,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-653200,653200,和田地区,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-653201,653201,和田市,county,653200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B89261337278661,Hetianshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hetianshi
place:cn-653221,653221,和田县,county,653200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B1112091898416,Hetianxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hetianxian
place:cn-653222,653222,墨玉县,county,653200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B48697891687306,Moyuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Moyuxian
place:cn-653223,653223,皮山县,county,653200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B89672063790768,Pishanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Pishanxian
place:cn-653224,653224,洛浦县,county,653200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B22406189528444,Luopuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Luopuxian
place:cn-653225,653225,策勒县,county,653200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B11484115656970,Celexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Celexian
place:cn-653226,653226,于田县,county,653200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-653227,653227,民丰县,county,653200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94398631630715,Minfengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Minfengxian
place:cn-653228,653228,和康县,county,653200,mca-2024,mca-2024,2024,2024,2017,,,今界为 2017 年近似，名称为 2024 年；代码仅见于民政部 2024（modood 2.7.0 无此码）；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-653229,653229,和安县,county,653200,mca-2024,mca-2024,2024,2024,2017,,,今界为 2017 年近似，名称为 2024 年；代码仅见于民政部 2024（modood 2.7.0 无此码）；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-654000,654000,伊犁哈萨克自治州,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-654002,654002,伊宁市,county,654000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B85233502536199,Yiningshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yiningshi
place:cn-654003,654003,奎屯市,county,654000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B5867719674470,Kuitunshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Kuitunshi
place:cn-654004,654004,霍尔果斯市,county,654000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-654021,654021,伊宁县,county,654000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B91471974013893,Yiningxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yiningxian
place:cn-654022,654022,察布查尔锡伯自治县,county,654000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-654023,654023,霍城县,county,654000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37374270123703,Huochengxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Huochengxian
place:cn-654024,654024,巩留县,county,654000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B61297794416649,Gongliuxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Gongliuxian
place:cn-654025,654025,新源县,county,654000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B3898938681300,Xinyuanxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Xinyuanxian
place:cn-654026,654026,昭苏县,county,654000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-654027,654027,特克斯县,county,654000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-654028,654028,尼勒克县,county,654000,modood@2.7.0,mca-2024,2023,2024,2017,17275852B17542549180350,Nilekexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Nilekexian
place:cn-654200,654200,塔城地区,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-654201,654201,塔城市,county,654200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B20720560043260,Tachengshi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tachengshi
place:cn-654202,654202,乌苏市,county,654200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-654203,654203,沙湾市,county,654200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-654221,654221,额敏县,county,654200,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-654224,654224,托里县,county,654200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94946930956337,Tuolixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Tuolixian
place:cn-654225,654225,裕民县,county,654200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B60193722471131,Yuminxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Yuminxian
place:cn-654226,654226,和布克赛尔蒙古自治县,county,654200,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37064282783029,Hebukesaiermengguzizhixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Hebukesaiermengguzizhixian
place:cn-654300,654300,阿勒泰地区,prefecture,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；非县级不挂 ADM2 积木
place:cn-654301,654301,阿勒泰市,county,654300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B94643602360979,Aletaishi,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Aletaishi
place:cn-654321,654321,布尔津县,county,654300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B37724859432078,Buerjinxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Buerjinxian
place:cn-654322,654322,富蕴县,county,654300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B28125474199098,Fuyunxian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fuyunxian
place:cn-654323,654323,福海县,county,654300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B33058780855929,Fuhaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Fuhaixian
place:cn-654324,654324,哈巴河县,county,654300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B9631287381162,Habahexian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Habahexian
place:cn-654325,654325,青河县,county,654300,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；今政区县级去调拼音不唯一，拒绝匹配
place:cn-654326,654326,吉木乃县,county,654300,modood@2.7.0,mca-2024,2023,2024,2017,17275852B65284596069119,Jimunaixian,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；ADM2 唯一拼音匹配 Jimunaixian
place:cn-659001,659001,石河子市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-659002,659002,阿拉尔市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-659003,659003,图木舒克市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-659004,659004,五家渠市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-659005,659005,北屯市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-659006,659006,铁门关市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-659007,659007,双河市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-659008,659008,可克达拉市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-659009,659009,昆玉市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-659010,659010,胡杨河市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-659011,659011,新星市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-659012,659012,白杨市,county,650000,modood@2.7.0,mca-2024,2023,2024,2017,,,今界为 2017 年近似，名称为 2024 年；codeYear 2023 ≠ nameYear 2024；上级跳过未收录码 659000 → 650000；无唯一 ADM2 shapeName 拼音对应（2017 积木或更名）
place:cn-710000,710000,台湾省,province,,mca-2024,mca-2024,2024,2024,2017,,,今界为 2017 年近似，名称为 2024 年；代码仅见于民政部 2024（modood 2.7.0 无此码）；非县级不挂 ADM2 积木
place:cn-810000,810000,香港特别行政区,province,,mca-2024,mca-2024,2024,2024,2017,,,今界为 2017 年近似，名称为 2024 年；代码仅见于民政部 2024（modood 2.7.0 无此码）；非县级不挂 ADM2 积木
place:cn-820000,820000,澳门特别行政区,province,,mca-2024,mca-2024,2024,2024,2017,,,今界为 2017 年近似，名称为 2024 年；代码仅见于民政部 2024（modood 2.7.0 无此码）；非县级不挂 ADM2 积木
`),n}function i(e){return e?r().get(e)?.adm2ShapeId??null:null}var a=`modern-admin-outline`,o={type:`FeatureCollection`,features:[]};function s(e,t){if(!e||!t)return null;for(let n of e.features){let e=n.properties??{};if((e.shapeID??e.shapeId)===t)return n}return null}function c(e){return e?.geometry?{type:`FeatureCollection`,features:[e]}:o}function l(e,t){let n=i(e);return n?c(s(t,n)):o}async function u(e,t=fetch){try{let n=new URL(`data/admin/adm2-boundaries.geojson`,e).href,r=await t(n);if(!r.ok)return null;let i=await r.json();if(!i||typeof i!=`object`)return null;let a=i;return a.type!==`FeatureCollection`||!Array.isArray(a.features)?null:a}catch{return null}}var d=`#6a6a6a`;function f(e){e.getSource(`modern-admin-outline`)||e.addSource(a,{type:`geojson`,data:o}),e.getLayer(`modern-admin-outline-line`)||e.addLayer({id:`modern-admin-outline-line`,type:`line`,source:a,paint:{"line-color":d,"line-width":1.5,"line-dasharray":[2,2],"line-opacity":.9}})}function p(e,t){e.getSource(a)?.setData(t)}var m=null;function h(e){return m||=u(e),m}async function g(e,t,n){if(f(e),!n)return p(e,o),o;let r=l(n,await h(t));return p(e,r),r}export{g as applyModernPlaceOutline,f as ensureModernOutlineLayer};