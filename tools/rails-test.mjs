import { createVehicle, stepVehicle, PHYSICS_DT } from '../src/vehicle.js';
const D=180/Math.PI;
function run(name, script, total){
  const s=createVehicle(); s.x=0;s.z=-150;s.heading=0; let t=0,maxOff=0,maxBody=0,maxSlip=0,rows=[],next=0,maxYawAcc=0,py=0;
  while(t<total){stepVehicle(s,script(t),PHYSICS_DT);t+=PHYSICS_DT; maxOff=Math.max(maxOff,Math.abs(s.offset)); maxBody=Math.max(maxBody,Math.abs(s.bodyYaw*D)); maxSlip=Math.max(maxSlip,Math.abs(s.slipAngle*D));
   if(t>0.1){maxYawAcc=Math.max(maxYawAcc,Math.abs(s.yawRate-py)/PHYSICS_DT);} py=s.yawRate;
   if(t>=next){rows.push(`t=${t.toFixed(1)} in=${script(t).toFixed(2)} offset=${s.offset.toFixed(2)}m body=${(s.bodyYaw*D).toFixed(0)}° drift(body vs travel)=${(s.slipAngle*D).toFixed(0)}°`);next+=0.25;}}
  console.log('== '+name); console.log(rows.join('\n')); console.log(`max offset ${maxOff.toFixed(2)} m, max body ${maxBody.toFixed(0)}°, max body-vs-travel ${maxSlip.toFixed(0)}°, max yaw accel ${(maxYawAcc*D).toFixed(0)}°/s²`);}
run('hold right 2s, let go', t=>t>1&&t<3?1:0, 5);
run('flick L/R', t=>t<1?0:t<2?-1:t<3?1:t<4?-1:0, 6);
