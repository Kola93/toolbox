export type Category = 'cardio' | 'lower' | 'upper' | 'core' | 'warmup' | 'stretch';
export type Impact = 'low' | 'high';

export interface Exercise {
  id: string;
  name: string;
  icon: string;
  category: Category;
  /** High impact = jumping; skipped in low-impact mode (knees, neighbours downstairs). */
  impact: Impact;
  /** 1 beginner … 3 advanced. */
  level: 1 | 2 | 3;
  /** Metabolic equivalent, used for calorie estimates. */
  met: number;
  muscles: string;
  cues: string[];
  /** Switch sides halfway through the interval. */
  perSide?: boolean;
  easier?: string;
  harder?: string;
}

const E = (
  id: string,
  name: string,
  icon: string,
  category: Category,
  impact: Impact,
  level: 1 | 2 | 3,
  met: number,
  muscles: string,
  cues: string[],
  extra: Partial<Exercise> = {},
): Exercise => ({ id, name, icon, category, impact, level, met, muscles, cues, ...extra });

export const EXERCISES: Exercise[] = [
  // Warm-up
  E('march', 'March in place', '🚶', 'warmup', 'low', 1, 3.5, 'Legs, heart rate', ['Lift knees to hip height if you can', 'Swing your arms', 'Stay tall, breathe steadily']),
  E('arm-circles', 'Arm circles', '🔄', 'warmup', 'low', 1, 2.5, 'Shoulders', ['Arms straight out to the sides', 'Small circles growing bigger', 'Reverse direction halfway']),
  E('hip-circles', 'Hip circles', '⭕', 'warmup', 'low', 1, 2.5, 'Hips, lower back', ['Hands on hips, feet hip-width', 'Draw slow, big circles with your hips', 'Change direction halfway']),
  E('torso-twists', 'Torso twists', '🌀', 'warmup', 'low', 1, 2.8, 'Spine, obliques', ['Feet planted, knees soft', 'Rotate from the waist, arms loose', 'Let the back heel pivot']),
  E('leg-swings', 'Leg swings', '🦵', 'warmup', 'low', 1, 2.8, 'Hips, hamstrings', ['Hold a wall for balance', 'Swing one leg forward and back', 'Controlled, not forced'], { perSide: true }),
  E('inchworm', 'Inchworm', '🐛', 'warmup', 'low', 2, 4, 'Hamstrings, shoulders, core', ['Fold forward, hands to the floor', 'Walk hands out to a plank', 'Walk them back and stand up']),

  // Cardio
  E('jumping-jacks', 'Jumping jacks', '⭐', 'cardio', 'high', 1, 8, 'Full body, heart', ['Jump feet out as arms go overhead', 'Land softly on the balls of your feet', 'Keep a steady rhythm'], { easier: 'step-jacks' }),
  E('step-jacks', 'Step jacks', '✳️', 'cardio', 'low', 1, 5, 'Full body, heart', ['Step one foot out as arms go up', 'Return and switch sides', 'Move briskly, no jumping'], { harder: 'jumping-jacks' }),
  E('high-knees', 'High knees', '🏃', 'cardio', 'high', 2, 8, 'Hip flexors, legs, heart', ['Run on the spot', 'Drive knees up to hip height', 'Pump your arms'], { easier: 'marching-knees' }),
  E('marching-knees', 'Fast knee march', '🚶‍♂️', 'cardio', 'low', 1, 5, 'Hip flexors, core', ['March fast, knees high', 'Stay on your toes', 'Arms pumping'], { harder: 'high-knees' }),
  E('butt-kicks', 'Butt kicks', '🦶', 'cardio', 'high', 1, 7, 'Hamstrings, heart', ['Jog on the spot', 'Kick heels towards your glutes', 'Stay light and quick'], { easier: 'heel-taps' }),
  E('heel-taps', 'Standing heel taps', '👟', 'cardio', 'low', 1, 4.5, 'Hamstrings, heart', ['Alternate bringing heels up behind you', 'Reach the opposite hand back', 'Keep a brisk pace']),
  E('skaters', 'Skater hops', '⛸️', 'cardio', 'high', 2, 7.5, 'Glutes, legs, balance', ['Hop sideways onto one foot', 'Swing the other leg behind', 'Land softly and bounce back'], { easier: 'skater-steps' }),
  E('skater-steps', 'Skater steps', '🛼', 'cardio', 'low', 1, 5, 'Glutes, legs', ['Big step to the side', 'Cross the back leg behind', 'Bend the standing knee']),
  E('burpees', 'Burpees', '💥', 'cardio', 'high', 3, 8, 'Full body', ['Squat, hands down, jump feet back', 'Chest towards floor (optional)', 'Jump feet in and leap up'], { easier: 'walkout-burpee' }),
  E('walkout-burpee', 'Step-back burpee', '🧱', 'cardio', 'low', 2, 6, 'Full body', ['Squat and place hands down', 'Step feet back to a plank, one at a time', 'Step in and stand tall'], { harder: 'burpees' }),
  E('mountain-climbers', 'Mountain climbers', '⛰️', 'cardio', 'low', 2, 8, 'Core, shoulders, heart', ['High plank, hands under shoulders', 'Drive knees to chest one at a time', 'Hips level, move fast'], { easier: 'slow-climbers' }),
  E('slow-climbers', 'Slow climbers', '🧗', 'cardio', 'low', 1, 4.5, 'Core, shoulders', ['High plank', 'Step one knee in, then the other', 'Controlled pace, hips steady'], { harder: 'mountain-climbers' }),
  E('shadow-boxing', 'Shadow boxing', '🥊', 'cardio', 'low', 1, 6, 'Arms, shoulders, core', ['Fists up, light on your feet', 'Jab, cross, hook', 'Rotate from the hips']),
  E('jump-squats', 'Jump squats', '🦘', 'cardio', 'high', 3, 8, 'Legs, glutes', ['Squat down, then jump up', 'Land softly back into the squat', 'Knees track over toes'], { easier: 'squat-reach' }),
  E('squat-reach', 'Squat to reach', '🙆', 'cardio', 'low', 1, 5, 'Legs, shoulders', ['Squat down', 'Stand and reach up onto your toes', 'Keep it flowing']),
  E('fast-feet', 'Fast feet', '⚡', 'cardio', 'high', 2, 7.5, 'Legs, heart', ['Half squat, weight on the balls of your feet', 'Patter your feet as fast as you can', 'Chest up'], { easier: 'marching-knees' }),

  // Lower body
  E('squat', 'Squat', '🍑', 'lower', 'low', 1, 5, 'Thighs, glutes', ['Feet shoulder-width', 'Sit back as if onto a chair', 'Push through heels to stand'], { harder: 'jump-squats' }),
  E('sumo-squat', 'Sumo squat', '🤼', 'lower', 'low', 1, 5, 'Inner thighs, glutes', ['Wide stance, toes turned out', 'Lower straight down', 'Knees follow toes']),
  E('reverse-lunge', 'Reverse lunge', '🚶‍♀️', 'lower', 'low', 2, 5, 'Thighs, glutes, balance', ['Step one foot back', 'Lower until both knees bend ~90°', 'Alternate legs']),
  E('side-lunge', 'Side lunge', '↔️', 'lower', 'low', 2, 5, 'Inner thighs, glutes', ['Step wide to one side', 'Sit back into that hip, other leg straight', 'Alternate sides']),
  E('curtsy-lunge', 'Curtsy lunge', '💃', 'lower', 'low', 2, 5, 'Glutes, thighs', ['Step one leg behind and across', 'Lower with control', 'Alternate sides']),
  E('jump-lunges', 'Jump lunges', '🦿', 'lower', 'high', 3, 8, 'Legs, glutes, heart', ['Start in a lunge', 'Jump and switch legs mid-air', 'Land softly'], { easier: 'reverse-lunge' }),
  E('glute-bridge', 'Glute bridge', '🌉', 'lower', 'low', 1, 3.5, 'Glutes, hamstrings', ['Lie on your back, knees bent', 'Squeeze glutes and lift hips', 'Pause at the top']),
  E('single-leg-bridge', 'Single-leg bridge', '🌁', 'lower', 'low', 2, 4, 'Glutes, hamstrings, core', ['Bridge position, one leg extended', 'Lift hips with the planted leg', 'Keep hips level'], { perSide: true, easier: 'glute-bridge' }),
  E('wall-sit', 'Wall sit', '🧱', 'lower', 'low', 2, 4.5, 'Thighs', ['Back flat against a wall', 'Slide down to knees at ~90°', 'Hold and breathe']),
  E('calf-raises', 'Calf raises', '🩰', 'lower', 'low', 1, 3, 'Calves', ['Stand tall, hold a wall if needed', 'Rise onto your toes', 'Lower slowly']),
  E('squat-pulses', 'Squat pulses', '🔥', 'lower', 'low', 2, 5.5, 'Thighs, glutes', ['Hold a low squat', 'Pulse up and down a few cm', 'Keep chest up']),

  // Upper body
  E('wall-pushup', 'Wall push-up', '🖐️', 'upper', 'low', 1, 3, 'Chest, arms', ['Hands on a wall at chest height', 'Bend elbows to bring chest in', 'Body in a straight line'], { harder: 'knee-pushup' }),
  E('knee-pushup', 'Knee push-up', '🙇', 'upper', 'low', 1, 3.8, 'Chest, arms, core', ['Knees down, hands under shoulders', 'Lower chest towards the floor', 'Push back up, hips in line'], { easier: 'wall-pushup', harder: 'pushup' }),
  E('pushup', 'Push-up', '💪', 'upper', 'low', 2, 5, 'Chest, arms, core', ['High plank, hands slightly wider than shoulders', 'Lower chest with elbows ~45°', 'Press up, body straight'], { easier: 'knee-pushup', harder: 'pike-pushup' }),
  E('pike-pushup', 'Pike push-up', '🔺', 'upper', 'low', 3, 5, 'Shoulders, arms', ['Hips high in an upside-down V', 'Bend elbows, head towards the floor', 'Press back up'], { easier: 'pushup' }),
  E('shoulder-taps', 'Plank shoulder taps', '👋', 'upper', 'low', 2, 4.5, 'Shoulders, core', ['High plank, feet wide', 'Tap the opposite shoulder', 'Keep hips still']),
  E('plank-updown', 'Plank up-downs', '↕️', 'upper', 'low', 3, 6, 'Arms, shoulders, core', ['Start on forearms', 'Press up to hands one arm at a time', 'Lower back down, alternate lead arm']),
  E('superman', 'Superman', '🦸', 'upper', 'low', 1, 3, 'Back, glutes', ['Lie face down, arms forward', 'Lift arms, chest and legs', 'Hold briefly and lower']),
  E('arm-pulses', 'Arm pulses', '✋', 'upper', 'low', 1, 3, 'Shoulders', ['Arms out to the sides, palms down', 'Small fast pulses up', 'Keep shoulders away from ears']),

  // Core
  E('plank', 'Forearm plank', '📏', 'core', 'low', 1, 4, 'Core, shoulders', ['Elbows under shoulders', 'Body straight from head to heels', 'Squeeze glutes, breathe']),
  E('side-plank', 'Side plank', '📐', 'core', 'low', 2, 4, 'Obliques, shoulders', ['On one forearm, feet stacked or knees down', 'Lift hips into a straight line', 'Switch sides halfway'], { perSide: true }),
  E('dead-bug', 'Dead bug', '🐞', 'core', 'low', 1, 3.5, 'Deep core', ['On your back, arms up, knees at 90°', 'Lower opposite arm and leg slowly', 'Lower back stays on the floor']),
  E('bird-dog', 'Bird dog', '🐕', 'core', 'low', 1, 3, 'Core, back, glutes', ['On hands and knees', 'Reach opposite arm and leg out', 'Pause, return, alternate']),
  E('bicycle-crunch', 'Bicycle crunch', '🚲', 'core', 'low', 2, 5, 'Abs, obliques', ['Hands lightly behind your head', 'Elbow towards the opposite knee', 'Extend the other leg']),
  E('leg-raises', 'Leg raises', '🦵', 'core', 'low', 2, 4, 'Lower abs', ['Lie flat, hands under hips', 'Raise straight legs up', 'Lower slowly without touching the floor']),
  E('flutter-kicks', 'Flutter kicks', '🏊', 'core', 'low', 2, 4.5, 'Lower abs, hip flexors', ['Lie flat, legs a little off the floor', 'Small fast up-and-down kicks', 'Lower back pressed down']),
  E('russian-twist', 'Russian twist', '🔃', 'core', 'low', 2, 4.5, 'Obliques', ['Sit, lean back slightly, knees bent', 'Rotate hands side to side', 'Lift feet to make it harder']),
  E('hollow-hold', 'Hollow hold', '🥣', 'core', 'low', 3, 4.5, 'Abs', ['Lie flat, press lower back down', 'Lift shoulders and legs', 'Hold a banana shape']),
  E('reverse-crunch', 'Reverse crunch', '🔙', 'core', 'low', 1, 4, 'Lower abs', ['On your back, knees bent up', 'Curl hips off the floor', 'Lower slowly']),
  E('plank-jacks', 'Plank jacks', '🌟', 'core', 'high', 2, 7, 'Core, shoulders, heart', ['High plank', 'Jump feet wide and back together', 'Hips stay level'], { easier: 'plank-steps' }),
  E('plank-steps', 'Plank step-outs', '👣', 'core', 'low', 1, 4.5, 'Core, shoulders', ['High plank', 'Step one foot out to the side and back', 'Alternate feet']),

  // Cool-down stretches
  E('quad-stretch', 'Standing quad stretch', '🦩', 'stretch', 'low', 1, 2.3, 'Thighs', ['Hold a wall, pull one heel to your glute', 'Knees together, hips forward', 'Switch halfway'], { perSide: true }),
  E('hamstring-stretch', 'Forward fold', '🙇‍♀️', 'stretch', 'low', 1, 2.3, 'Hamstrings, back', ['Soft knees', 'Fold forward and let your head hang', 'Breathe slowly']),
  E('childs-pose', "Child's pose", '🧘', 'stretch', 'low', 1, 2.3, 'Back, hips', ['Knees wide, sit back on heels', 'Arms long in front', 'Relax your forehead down']),
  E('cobra', 'Cobra stretch', '🐍', 'stretch', 'low', 1, 2.3, 'Abs, chest', ['Lie face down, hands under shoulders', 'Gently press chest up', 'Hips stay on the floor']),
  E('figure-four', 'Figure-four stretch', '4️⃣', 'stretch', 'low', 1, 2.3, 'Glutes, hips', ['On your back, ankle over the opposite knee', 'Pull the lower leg towards you', 'Switch halfway'], { perSide: true }),
  E('chest-opener', 'Chest opener', '🫶', 'stretch', 'low', 1, 2.3, 'Chest, shoulders', ['Clasp hands behind your back', 'Lift arms and open the chest', 'Shoulders down']),
  E('cat-cow', 'Cat-cow', '🐈', 'stretch', 'low', 1, 2.3, 'Spine', ['On hands and knees', 'Round your back, then arch it', 'Move with your breath']),
  E('side-stretch', 'Standing side stretch', '🌙', 'stretch', 'low', 1, 2.3, 'Sides, shoulders', ['Reach one arm overhead', 'Lean to the opposite side', 'Switch halfway'], { perSide: true }),
];

export const BY_ID: Record<string, Exercise> = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

export const CATEGORY_LABEL: Record<Category, string> = {
  cardio: '❤️ Cardio',
  lower: '🍑 Legs & glutes',
  upper: '💪 Upper body',
  core: '🎯 Core',
  warmup: '🌅 Warm-up',
  stretch: '🧘 Stretch',
};
