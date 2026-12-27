// Through the walls: the script. Picture and music both read their timing from here.
// Time is counted in bars of 3/4. Everything on screen is a pure function of the bar number, so the film can be scrubbed.
export const BEAT = 0.625, BAR = BEAT * 3, END = 122;

// The tune, as each neighbour has it. [pitch, beats, 1 = this is the bit they changed, pitch it used to be]
export const TUNES = {
  ines:   [[67,1],[71,1],[69,1],[64,2],[62,1],[67,1],[69,1],[71,1],[69,3]],
  okafor: [[67,1],[71,1],[69,1],[64,2],[74,1,1,62],[67,1],[69,1],[71,1],[69,3]],
  nell:   [[67,.5,1,67],[67,.5,1,67],[71,1],[69,1],[64,2],[74,1],[67,1],[69,1],[71,1],[69,3]],
  pell:   [[67,.5],[67,.5],[71,1.5,1,71],[69,.5,1,69],[64,1],[74,2,1,74],[67,1.5,1,67],[69,.5,1,69],[71,1],[69,3]],
  bashir: [[67,.5],[67,.5],[71,1.5],[69,.5],[64,1],[74,1],[72,1,1,74],[67,1.5],[69,.5],[71,1],[69,3]],
  wen:    [[67,.5],[67,.5],[71,1.5],[69,.5],[64,1],[74,1],[72,1],[67,1.5],[69,.5],[76,1,1,71],[69,3]],
  ending: [[71,1,1],[69,1,1],[62,1,1],[67,3,1]],
  whole:  [[67,.5],[67,.5],[71,1.5],[69,.5],[64,1],[74,1],[72,1],[67,1.5],[69,.5],[76,1],[69,3],[71,1],[69,1],[62,1],[67,3]],
};

// When each version is played: [who, bar it starts on, which tune]
export const PLAYS = [
  ['ines', 14, 'ines'], ['okafor', 26, 'okafor'], ['nell', 34, 'nell'], ['pell', 42, 'pell'], ['bashir', 52, 'bashir'],
  ['wen', 61, 'wen'], ['phone', 75, 'wen'], ['sister', 80, 'ending'], ['teodor', 88, 'whole'],
  ['home', 100, 'whole'], ['all', 106, 'whole'],
];

// Subtitles: [from bar, to bar, words]
export const LINES = [
  [1, 3.3, 'My mother hummed one tune her whole life.'],
  [4, 6.2, 'I never asked her what it was.'],
  [10.5, 12.8, 'Tonight she’s been dead a year.'],
  [13.1, 15.6, 'This is what I could remember. Nine notes.'],
  [18.3, 19.9, 'After that, nothing.'],
  [20.3, 22.5, 'I thought nobody was listening.'],
  [23.3, 26, 'Next door, Mr Okafor was washing two plates. He only uses one.'],
  [27, 29.8, 'He whistled it back, and put my low note up high.'],
  [31.7, 33.8, 'Nell was supposed to be asleep.'],
  [34.6, 37.7, 'She sang it to her rabbit. “Arthur” needs two notes.'],
  [39.8, 42, 'Mrs Pell heard a waltz, so she got up.'],
  [43, 46.6, 'She danced it with Frank, who died in 1987.'],
  [48.9, 51.3, 'Bashir leaves for the bakery at twenty to three.'],
  [53, 56.6, 'There was one more step than there were notes, so he added one.'],
  [58, 60.9, 'Wen was mending a radio. Its owner had died. She was mending it anyway.'],
  [62.2, 65.4, 'The dial slipped, and one note jumped. She left it like that.'],
  [68.8, 71.2, 'Ros was on the phone to her sister in Melbourne.'],
  [71.7, 73.6, '“What’s that?” said her sister.'],
  [78.3, 79.9, 'It stopped where it always stops.'],
  [81.3, 84.2, 'And her sister, who grew up on these stairs, sang the rest.'],
  [85.2, 87.6, 'Teodor didn’t need telling. He knew all of it.'],
  [88.4, 91.5, 'Every morning at ten past six, he opened his door to say hello to her.'],
  [92, 94.8, 'She washed these stairs for thirty-one years.'],
  [95.4, 97.6, 'My mother.'],
  [104.4, 107, 'It had been in the building the whole time.'],
  [116.6, 120, 'I went round to thank them. It took all day.'],
];

// Names on the walls: [room, from bar, to bar, words, clock]
export const NAMES = [
  ['3L', 12.6, 15.7, 'Ines', '22:40'], ['3R', 22.6, 26.9, 'Mr Okafor', '22:52'], ['2R', 31.2, 35, 'Nell', '23:35'],
  ['2L', 39.3, 43, 'Mrs Pell', '00:20'], ['1L', 48.5, 51.6, 'Bashir', '02:40'], ['1R', 57.6, 62, 'Wen', '03:20'],
  ['4R', 69.4, 73.4, 'Ros', '03:45'], ['4L', 84.4, 89, 'Teodor', '06:10'],
];

// Laying a tune out on the beat: → [{beat, dur, pitch, hit, was}]
export const lay = id => { let b = 0; return TUNES[id].map(([pitch, dur, hit, was]) => { const n = { beat: b, dur, pitch, hit: !!hit, was }; b += dur; return n; }); };
