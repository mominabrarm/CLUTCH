export type PracticeQuestion = {
  id: string;
  question: string;
  options: [string, string, string, string];
  answerIndex: 0 | 1 | 2 | 3;
  explanation: string;
};

export type PublicPracticeQuestion = Omit<PracticeQuestion, "answerIndex" | "explanation">;

export const PRACTICE_TEST_LENGTH = 15;
export const PRACTICE_PASS_MARK = 9;
export const PRACTICE_READY_MARK = 12;

export const PRACTICE_QUESTIONS: readonly PracticeQuestion[] = [
  {
    id: "q01",
    question: "What shape is a mandatory road sign in India (such as Stop or Speed Limit)?",
    options: [
      "Triangle with a red border",
      "Circle (except Stop octagon and Give Way inverted triangle)",
      "Square with a blue background",
      "Diamond with a yellow background",
    ],
    answerIndex: 1,
    explanation:
      "Mandatory signs are circular so drivers recognise rules immediately, with Stop (octagon) and Give Way (inverted triangle) as the two special exceptions.",
  },
  {
    id: "q02",
    question: "What shape is a cautionary (warning) road sign in India?",
    options: ["Octagon", "Circle", "Upward triangle with a red border", "Rectangle"],
    answerIndex: 2,
    explanation:
      "Cautionary signs use an upward-pointing triangle with a red border to warn drivers about hazards ahead.",
  },
  {
    id: "q03",
    question: "When you see an inverted triangle sign with a red border, what must you do?",
    options: [
      "Stop completely even if the road is empty",
      "Give way to traffic on the priority road",
      "Increase speed to clear the junction",
      "Honk continuously and proceed",
    ],
    answerIndex: 1,
    explanation:
      "The inverted triangle is the Give Way sign: slow down and yield to vehicles already on the main road.",
  },
  {
    id: "q04",
    question: "What does a flashing amber (yellow) traffic signal mean?",
    options: [
      "Stop and wait for green",
      "Traffic lights are working normally; accelerate",
      "Slow down and proceed with extra caution",
      "Pedestrians are forbidden to cross",
    ],
    answerIndex: 2,
    explanation:
      "A flashing amber signal warns you to reduce speed, check both sides carefully, and move only when safe.",
  },
  {
    id: "q05",
    question: "What does a flashing red traffic light require you to do?",
    options: [
      "Slow down without stopping",
      "Come to a full stop, check the road, and proceed only when safe",
      "Turn around immediately",
      "Ignore the signal during daytime",
    ],
    answerIndex: 1,
    explanation:
      "Treat a flashing red light like a Stop sign: stop fully, yield to crossing traffic, and go only when clear.",
  },
  {
    id: "q06",
    question: "On a road without lane markings, which side should you drive on in India?",
    options: [
      "Right side of the road",
      "Centre of the road",
      "Left side of the road",
      "Whichever side has fewer potholes",
    ],
    answerIndex: 2,
    explanation:
      "India follows left-hand traffic; keep left so oncoming vehicles pass safely on your right.",
  },
  {
    id: "q07",
    question: "Which side should you normally overtake another vehicle on?",
    options: ["Left side", "Right side", "Either side if you honk", "Footpath shoulder"],
    answerIndex: 1,
    explanation:
      "Always overtake on the right side unless the vehicle ahead has signalled a right turn and moved right.",
  },
  {
    id: "q08",
    question: "What does a solid continuous white or yellow line in the centre of a road mean?",
    options: [
      "Overtaking is encouraged",
      "You may park in the centre",
      "Do not cross the line to overtake",
      "The road is one-way ahead",
    ],
    answerIndex: 2,
    explanation:
      "A solid centre line indicates poor visibility or high risk, so you must stay in your lane and not cross it.",
  },
  {
    id: "q09",
    question: "What does a blue circular sign showing a white arrow pointing straight ahead mean?",
    options: [
      "No entry",
      "Compulsory keep straight ahead",
      "Parking permitted straight ahead",
      "Hospital straight ahead",
    ],
    answerIndex: 1,
    explanation:
      "Blue circular signs indicate compulsory instructions; a straight arrow means you must go straight.",
  },
  {
    id: "q10",
    question: "What does a circular red-bordered sign showing a crossed-out horn mean?",
    options: [
      "Horn repair ahead",
      "Mandatory honking zone",
      "No honking (silence zone)",
      "Loud vehicle lane",
    ],
    answerIndex: 2,
    explanation:
      "A crossed-out horn marks a silence zone such as near a hospital or school where honking is prohibited.",
  },
  {
    id: "q11",
    question: "When approaching a pedestrian zebra crossing with people waiting to cross, you must:",
    options: [
      "Sound the horn and pass quickly",
      "Slow down and stop before the stop line to let them cross",
      "Weave around pedestrians",
      "Drive onto the zebra stripes to block them",
    ],
    answerIndex: 1,
    explanation:
      "Pedestrians have priority at a zebra crossing; stop behind the white stop line until they finish crossing.",
  },
  {
    id: "q12",
    question: "At a roundabout without traffic signals, who has the right of way?",
    options: [
      "Vehicles entering the roundabout",
      "Vehicles already inside the roundabout from your right",
      "The largest vehicle",
      "Vehicles honking first",
    ],
    answerIndex: 1,
    explanation:
      "Yield to traffic already circulating inside the roundabout coming from your right before you enter.",
  },
  {
    id: "q13",
    question: "What is the minimum age to get a learner's licence for a gearless scooter up to 50cc?",
    options: ["14 years", "16 years (with parent/guardian consent)", "18 years", "21 years"],
    answerIndex: 1,
    explanation:
      "A 16-year-old may apply for a gearless motorcycle licence under 50cc with written consent from a parent or guardian.",
  },
  {
    id: "q14",
    question: "What is the minimum wait after getting a learner's licence before taking the permanent driving test?",
    options: ["7 days", "15 days", "30 days", "90 days"],
    answerIndex: 2,
    explanation:
      "You must hold a valid learner's licence for at least 30 days (and within its 6-month validity) before the permanent test.",
  },
  {
    id: "q15",
    question: "How long is an Indian learner's licence (LLR) valid from the date of issue?",
    options: ["3 months", "6 months", "1 year", "5 years"],
    answerIndex: 1,
    explanation:
      "A learner's licence stays valid for 6 months from the date of issue across India.",
  },
  {
    id: "q16",
    question: "While driving with a learner's licence, what must the vehicle display?",
    options: [
      "A green sticker on the bumper",
      "A red 'L' plate clearly visible on both the front and rear",
      "No sign is required",
      "Only a rear yellow stripe",
    ],
    answerIndex: 1,
    explanation:
      "A red letter 'L' on a white background must be displayed front and rear to alert other road users.",
  },
  {
    id: "q17",
    question: "When an ambulance approaches behind you with siren and flashing lights, you should:",
    options: [
      "Speed up to stay ahead of it",
      "Move safely to the left and slow down or stop to give it free passage",
      "Brake suddenly in the middle of the lane",
      "Follow closely behind it to beat traffic",
    ],
    answerIndex: 1,
    explanation:
      "Emergency vehicles must be given immediate clear passage; pull left smoothly and never tail behind them.",
  },
  {
    id: "q18",
    question: "Which rule applies to using a mobile phone while driving?",
    options: [
      "Texting is allowed at slow speeds",
      "Calls are allowed if holding the phone with one hand",
      "Handheld phone use while driving is prohibited; park safely first",
      "Allowed on highways only",
    ],
    answerIndex: 2,
    explanation:
      "Using a handheld phone distracts the driver and is an offence; pull off the road safely before taking a call.",
  },
  {
    id: "q19",
    question: "When parking on an uphill slope facing upward, which way should you turn the front wheels?",
    options: [
      "Straight ahead",
      "Away from the kerb (if there is a kerb)",
      "Sharply toward the centre always",
      "It does not matter if the engine is off",
    ],
    answerIndex: 1,
    explanation:
      "Turning wheels away from the kerb uphill lets the rear of the front tyre catch the kerb if the car rolls back; always engage the handbrake and first gear too.",
  },
  {
    id: "q20",
    question: "What does a circular blue sign with a single red diagonal slash mean?",
    options: ["No entry", "No parking", "No stopping", "Speed limit ends"],
    answerIndex: 1,
    explanation:
      "One diagonal slash on blue/red circle means No Parking (brief drop-off allowed); an X (two slashes) means No Stopping or Standing.",
  },
  {
    id: "q21",
    question: "What does a circular red-bordered sign with a red 'X' over a blue background mean?",
    options: ["No parking only", "No stopping or standing", "Roundabout ahead", "One-way street"],
    answerIndex: 1,
    explanation:
      "Two crossed diagonal red lines mark a strict No Stopping zone where you cannot halt even briefly to pick up passengers.",
  },
  {
    id: "q22",
    question: "What is the safest way to keep distance behind the vehicle ahead on a wet road?",
    options: [
      "Drive closer so spray does not hit your screen",
      "Double your normal following distance",
      "Turn off headlights",
      "Use only the handbrake to slow down",
    ],
    answerIndex: 1,
    explanation:
      "Wet tyres have less grip and take much longer to stop, so leave at least double your normal gap.",
  },
  {
    id: "q23",
    question: "Which headlight beam should you use when driving toward oncoming traffic at night?",
    options: [
      "High beam to see further",
      "Low (dipped) beam to avoid dazzling the other driver",
      "Hazard lights only",
      "Turn all lights off",
    ],
    answerIndex: 1,
    explanation:
      "High beam temporarily blinds oncoming drivers; switch to dipped (low) beam when approaching another vehicle.",
  },
  {
    id: "q24",
    question: "When are hazard warning lights meant to be used?",
    options: [
      "When driving straight through a junction",
      "When parked illegally for a minute",
      "When your vehicle is stopped due to a breakdown or poses an immediate hazard",
      "While driving in light rain",
    ],
    answerIndex: 2,
    explanation:
      "Hazard lights warn others of a stationary broken-down vehicle or sudden road emergency—not normal driving or double parking.",
  },
  {
    id: "q25",
    question: "What does a sign showing a red circle with a white horizontal bar across it mean?",
    options: ["Speed breaker ahead", "No entry", "Hospital ahead", "End of restriction"],
    answerIndex: 1,
    explanation:
      "A solid red circle with a horizontal white bar is the No Entry sign; do not drive into that road.",
  },
  {
    id: "q26",
    question: "Before making a U-turn, what must you check?",
    options: [
      "Only that the horn works",
      "No 'No U-Turn' sign, clear mirrors, blind spots, and oncoming traffic",
      "That your high beam is on",
      "Nothing if the road is wide",
    ],
    answerIndex: 1,
    explanation:
      "Confirm U-turns are allowed by signage, signal early, check mirrors and blind spots, and yield to oncoming vehicles.",
  },
  {
    id: "q27",
    question: "Which documents must a driver be able to produce during a routine traffic check?",
    options: [
      "Aadhaar card only",
      "Driving licence, RC, valid insurance, and PUC certificate (physical or DigiLocker/mParivahan)",
      "Passport and electricity bill",
      "Bank statement only",
    ],
    answerIndex: 1,
    explanation:
      "Valid Driving Licence, Registration Certificate, Insurance, and Pollution Under Control certificate are mandatory.",
  },
  {
    id: "q28",
    question: "What does a triangular warning sign showing a black bump on a horizontal road line indicate?",
    options: ["Bridge ahead", "Speed breaker (hump) ahead", "Slippery road", "Falling rocks"],
    answerIndex: 1,
    explanation:
      "Slow down smoothly before a speed breaker to keep control, protect passengers, and avoid damaging suspension.",
  },
  {
    id: "q29",
    question: "At an unmanned railway crossing, what is the legal and safe rule?",
    options: [
      "Drive quickly across before a train arrives",
      "Stop, look both ways, and listen for any train before crossing",
      "Honk loudly to warn the train",
      "Stop directly on the tracks to check",
    ],
    answerIndex: 1,
    explanation:
      "Always halt completely well before the tracks, check both directions visually and audibly, and cross only when certain no train is coming.",
  },
  {
    id: "q30",
    question: "When you see a green circular sign or directional board with a white hospital cross/bed icon, it is:",
    options: [
      "A mandatory stop sign",
      "An informatory sign indicating a nearby hospital",
      "A prohibition against overtaking",
      "A warning for steep descent",
    ],
    answerIndex: 1,
    explanation:
      "Rectangular blue/green signs provide useful information such as hospitals, petrol pumps, parking, and highway directions.",
  },
];

const QUESTION_BY_ID = new Map<string, PracticeQuestion>(
  PRACTICE_QUESTIONS.map((item) => [item.id, item])
);

export function pickRandomPracticeQuestions(
  count: number = PRACTICE_TEST_LENGTH
): PublicPracticeQuestion[] {
  const pool = [...PRACTICE_QUESTIONS];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const current = pool[i];
    const swap = pool[j];
    if (current && swap) {
      pool[i] = swap;
      pool[j] = current;
    }
  }
  return pool.slice(0, count).map(({ id, question, options }) => ({
    id,
    question,
    options,
  }));
}

export type SubmittedPracticeAnswer = {
  questionId: string;
  selectedIndex: number;
};

export type GradedPracticeAnswer = {
  questionId: string;
  question: string;
  options: [string, string, string, string];
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
};

export function gradePracticeAttempt(answers: SubmittedPracticeAnswer[]): {
  score: number;
  total: number;
  passed: boolean;
  results: GradedPracticeAnswer[];
} {
  const seen = new Set<string>();
  const results: GradedPracticeAnswer[] = [];
  let score = 0;

  for (const answer of answers) {
    if (seen.has(answer.questionId)) continue;
    const item = QUESTION_BY_ID.get(answer.questionId);
    if (!item) continue;
    seen.add(answer.questionId);
    const isCorrect = answer.selectedIndex === item.answerIndex;
    if (isCorrect) score += 1;
    results.push({
      questionId: item.id,
      question: item.question,
      options: item.options,
      selectedIndex: answer.selectedIndex,
      correctIndex: item.answerIndex,
      isCorrect,
      explanation: item.explanation,
    });
  }

  const total = results.length;
  return {
    score,
    total,
    passed: score >= PRACTICE_PASS_MARK,
    results,
  };
}

export function computeReadyForLlTest(
  recentAttemptsDesc: Array<{ score: number; total?: number }>
): boolean {
  if (recentAttemptsDesc.length < 2) {
    return false;
  }
  return recentAttemptsDesc
    .slice(0, 2)
    .every((attempt) => attempt.score >= PRACTICE_READY_MARK);
}
