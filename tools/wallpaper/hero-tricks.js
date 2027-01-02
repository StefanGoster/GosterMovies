// Rotations are counted in turns around the board's vertical and long
// axes, and around the rider's vertical. A three and a tre are different.
export const tricks=Object.freeze({
  ollie:[0,0,0],skate:[0,-1,0],heel:[0,1,0],tre:[-1,-1,0],varial:[-.5,-1,0],
  fsFlip:[.5,-1,.5],gazelle:[1.5,0,1],under:[-1,1,0],
  shuv:[-.5,0,0],shuv3:[-1,0,0],bigspin:[-1,0,-.5],
  spin:[-1,0,-1],front:[1,0,1],half:[-.5,0,-.5],fsHalf:[.5,0,.5]
});
export const onBoard=name=>Object.hasOwn(tricks,name);
export const wheelsUp=name=>name==='display'||onBoard(name);
