// The test road's centre line (shared by the visuals and the scripted test drives).
import { CatmullRomCurve3, Vector3 } from 'three';

export const ROAD_HALF_WIDTH = 10; // 20 m wide, same as the clone's road (roadWidth 10 each side)

export function createRoadCurve() {
  const pts = [
    [0, -150], [0, -60], [30, 0], [90, 20], [150, -10], [205, 40], [190, 120], [120, 160],
    [60, 125], [0, 170], [-80, 195], [-160, 150], [-205, 60], [-150, 0], [-190, -70],
    [-160, -150], [-80, -185], [-25, -205],
  ].map(([x, z]) => new Vector3(x, 0, z));
  return new CatmullRomCurve3(pts, true, 'centripetal');
}
