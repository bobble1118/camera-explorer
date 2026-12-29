// The guided lessons. Each one sets up the scene, lists tasks that tick themselves, and asks one question.
//   tab    which tab it uses          setup  settings that differ from the defaults
//   step   the calculation step open  tasks  [text, test(S, step)], where S holds the current settings
//   ask    a question with either choices (right = index of the correct one) or a numeric answer

const near = (a, b, tol = 0.051) => Math.abs(a - b) <= tol;
const CLOSE_BOARD = { object: 'board', px: 1, py: 0, pz: 2, Y: -2.2, Z: 1.25, k1: 0, k2: 0, k3: 0, p1: 0, p2: 0 };

export const LESSONS = [
  {
    title: 'Meet the camera', tab: 'one-camera', step: 'pixel', setup: {},
    text: 'A camera turns the 3D world into a flat image as seen from one place. Move that place, and every object in the image shifts and changes size.',
    tasks: [
      ['Set position X to 1, which moves the camera right. Watch which way the cube goes.', S => near(S.X, 1)],
      ['Set X back to 0 and Y to −4, which moves the camera closer. Watch the size of the cube.', S => near(S.X, 0) && near(S.Y, -4)],
    ],
    ask: {
      text: 'The camera moves right. Which way does the object move in the image?',
      choices: ['Right', 'Left', 'It stays in place'], right: 1,
      hint: 'Not quite. Try sliding X again and watch the image.',
      why: 'Correct. The front of the cube was 4 m away, so moving 1 m right shifted it 600 × 1 ÷ 4 = 150 px to the left.',
    },
  },
  {
    title: 'Rotate or move', tab: 'one-camera', step: 'pixel', setup: {},
    text: 'Turning the camera and moving it can look alike at first. The difference is parallax: when the camera moves, near things shift more than far things, so hidden parts can appear.',
    tasks: [
      ['Set yaw to 15. The view swings, but you still see only the front of the cube.', S => near(S.yaw, 15, 0.5) && near(S.X, 0)],
      ['Set yaw back to 0 and position X to 2. Now another side of the cube appears.', S => near(S.yaw, 0, 0.5) && near(S.X, 2)],
    ],
    ask: {
      text: 'Two corners overlap exactly in the image. What can separate them?',
      choices: ['Only rotating the camera', 'Either one', 'Only moving the camera'], right: 2,
      hint: 'Not quite. Did rotating the camera ever show you a new side of the cube?',
      why: 'Correct. Overlapping corners lie on one ray through the camera centre. Rotation keeps the centre in place, so they stay on one ray.',
    },
  },
  {
    title: 'Follow one point', tab: 'one-camera', step: 'world', setup: {},
    text: 'A point passes through four steps on its way to a pixel. The third step divides by depth, and after that the image no longer knows how far away the point was.',
    tasks: [
      ['Open the Camera step. The third number is the depth z.', (S, step) => step === 'cam'],
      ['Open the Image plane step to see the division by depth.', (S, step) => step === 'plane'],
      ['Set the point to X 2, Y 3, Z 3, which is twice as deep. Check its pixel.', S => near(S.px, 2) && near(S.py, 3) && near(S.pz, 3)],
    ],
    ask: {
      text: 'A point is at (0.6, 0, 3) in camera axes, with fx = 600 and cx = 320. What is u, in pixels?',
      answer: 440, tol: 0.5, unit: 'px',
      hint: 'Not quite. Divide x by the depth, multiply by fx, then add cx.',
      why: 'Correct. 600 × 0.6 ÷ 3 + 320 = 440. The two points in the last task also shared one pixel, (470, 90), at different depths.',
    },
  },
  {
    title: 'Inside the lens', tab: 'one-camera', step: 'pixel', setup: {},
    text: 'The matrix K describes the inside of the camera. Focal length sets how large things appear. The principal point sets where the optical axis meets the image.',
    tasks: [
      ['Set fx to 900. The cube grows and the field of view narrows.', S => near(S.fx, 900, 5)],
      ['Set fx back to 600 and cx to 400. The picture shifts but keeps its size.', S => near(S.fx, 600, 5) && near(S.cx, 400, 2.5)],
    ],
    ask: {
      text: 'The front of the cube is 2 m wide and 4 m away. With fx = 900, how wide is it in pixels?',
      answer: 450, tol: 0.5, unit: 'px',
      hint: 'Not quite. Width in pixels is fx × width ÷ depth.',
      why: 'Correct. 900 × 2 ÷ 4 = 450 px. Doubling both the focal length and the distance would keep this width the same.',
    },
  },
  {
    title: 'Bend straight lines', tab: 'lens-distortion', step: 'bent', setup: CLOSE_BOARD,
    text: 'Real lenses bend straight lines. Radial distortion scales each point by a factor that depends on r, its distance from the centre, so the edges bend most and the centre hardly moves.',
    tasks: [
      ['Set k1 to −0.3. Lines bow outwards, which is called barrel distortion.', S => near(S.k1, -0.3, 0.011)],
      ['Set k1 to 0.3. Lines bow inwards, which is called pincushion distortion.', S => near(S.k1, 0.3, 0.011)],
    ],
    ask: {
      text: 'With k1 = −0.2 and all other coefficients 0, what is the radial factor at r = 0.5?',
      answer: 0.95, tol: 0.0011, unit: '',
      hint: 'Not quite. The factor is 1 + k1 × r².',
      why: 'Correct. 1 − 0.2 × 0.25 = 0.95, so the point moves 5% closer to the centre.',
    },
  },
  {
    title: 'Tilted lens', tab: 'lens-distortion', step: 'bent', setup: CLOSE_BOARD,
    text: 'If the lens is not quite parallel to the sensor, points also shift unevenly. This is tangential distortion, and p1 and p2 describe it.',
    tasks: [
      ['Set p2 to 0.05. Compare the left and right sides of the grid.', S => near(S.p2, 0.05, 0.0011) && near(S.p1, 0, 0.0011)],
      ['Set p2 back to 0 and p1 to 0.05. Compare the top and bottom.', S => near(S.p1, 0.05, 0.0011) && near(S.p2, 0, 0.0011)],
    ],
    ask: {
      text: 'What shows that distortion is tangential, not only radial?',
      choices: ['Opposite sides of the image bend differently', 'All four corners move inwards equally', 'The centre of the image is sharp'], right: 0,
      hint: 'Not quite. Radial distortion treats every direction the same way.',
      why: 'Correct. Radial distortion depends only on r, so with a centred principal point, opposite sides match. Tangential terms break that symmetry.',
    },
  },
  {
    title: 'One pixel, one line', tab: 'two-cameras', step: 'pixel', setup: { base: 1.5, toe: 17 },
    text: 'One pixel tells you a direction but not a distance. A second camera sees that whole direction as a line, called the epipolar line, and the matching pixel must lie on it.',
    tasks: [
      ['Open the Epipolar line step. The dots show the match for different depths.', (S, step) => step === 'line'],
      ['In the camera 1 image, click the top left corner of the cube.', S => near(S.px, -1) && near(S.py, -1) && near(S.pz, 2)],
      ['Set Right to 0, Ahead to 1 and Toe-in to 0. The line now runs through the epipole, where each camera sees the other.', S => near(S.base, 0, 0.01) && near(S.ahead, 1) && near(S.toe, 0, 0.5)],
    ],
    ask: {
      text: 'Why must the matching pixel lie on a line?',
      choices: ['Both cameras have the same focal length', 'Camera 2 sees the ray through pixel 1 as a line', 'The cameras are at the same height'], right: 1,
      hint: 'Not quite. Think about what one pixel in image 1 tells you.',
      why: 'Correct. The point is somewhere on that ray, so its image must be somewhere on the ray’s image. Matching needs a search along one line only.',
    },
  },
  {
    title: 'Recover depth', tab: 'two-cameras', step: 'found', setup: { base: 0.2 },
    text: 'Crossing the rays from two cameras gives back the depth that one image lost. Real pixels are never measured perfectly, and the distance between the cameras decides how much that matters.',
    tasks: [
      ['Set Error to 1, a one-pixel mistake. The depth changes from 4 m to about 4.14 m.', S => near(S.err, 1) && near(S.base, 0.2, 0.01)],
      ['Keep the error at 1 and set Right to 1.5. The depth is now almost correct.', S => near(S.err, 1) && near(S.base, 1.5, 0.01)],
    ],
    ask: {
      text: 'Two level cameras are 0.5 m apart, with fx = 600. A point shifts 60 px between the images. How deep is it, in metres?',
      answer: 5, tol: 0.01, unit: 'm',
      hint: 'Not quite. Depth is fx × baseline ÷ shift.',
      why: 'Correct. 600 × 0.5 ÷ 60 = 5 m. A wider baseline gives a larger shift, so one pixel of error matters less.',
    },
  },
];
