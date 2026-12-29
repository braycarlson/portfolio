export type Part = 'experience' | 'performance' | 'safety';

export interface PageStep {
    readonly heading: string;
    readonly name: string;
    readonly picture: string;
    readonly text: string;
}

export interface Page {
    readonly id: string;
    readonly name: string;
    readonly part: Part | null;
    readonly steps: readonly PageStep[];
}

export const PARTS: readonly { readonly id: Part; readonly name: string }[] = Object.freeze([
    { id: 'safety', name: 'Safety' },
    { id: 'performance', name: 'Performance' },
    { id: 'experience', name: 'Experience' },
]);

export const PAGES: readonly Page[] = Object.freeze([
    {
        id: 'opening',
        name: 'TigerStyle',
        part: null,
        steps: [
            {
                heading: 'Do the hard thing today to make tomorrow easy.',
                name: 'Opening',
                picture: 'A match burns in the dark and lights a face in profile under a violet '
                    + 'hat. The smoker lights a cigarette, a lamp turns on behind them, and the '
                    + 'word TigerStyle is painted beside the thin line of smoke.',
                text: 'TigerStyle is the software engineering method of TigerBeetle, a database '
                    + 'for financial transactions. This story explains its fifteen principles.',
            },
        ],
    },
    {
        id: 'power-of-ten',
        name: 'NASA’s Power of Ten',
        part: 'safety',
        steps: [
            {
                heading: 'There are ten rules.',
                name: 'Ten',
                picture: 'A pianist in a teal suit and an orange hat sits at a piano, seen from '
                    + 'above. One finger at a time presses a key, and ten strings light up.',
                text: 'Gerard Holzmann of NASA published ten rules for safety-critical code. '
                    + 'Several principles of TigerStyle are based on them.',
            },
            {
                heading: 'Rules need practice.',
                name: 'Practice',
                picture: 'The pianist plays a slow scale. One finger at a time rises high and '
                    + 'presses a key.',
                text: 'Holzmann compares the rules to a seat belt, which is a little '
                    + 'uncomfortable at first. A pianist also starts with slow scales.',
            },
            {
                heading: 'The rules become a habit.',
                name: 'Habit',
                picture: 'The pianist plays freely with both hands, and the strings vibrate in '
                    + 'many colors.',
                text: 'After some time, the rules become second nature. The pianist can now play '
                    + 'without thinking about each finger.',
            },
        ],
    },
    {
        id: 'explicit-limits',
        name: 'Explicit limits',
        part: 'safety',
        steps: [
            {
                heading: 'Everything has a limit.',
                name: 'No limit',
                picture: 'Whisky is poured into a glass that is already full. It runs over the '
                    + 'rim, spreads across the bar and drips down the front.',
                text: 'A glass has a fixed capacity, and a computer has limited memory. A program '
                    + 'without limits can use all of it.',
            },
            {
                heading: 'Define the limit first.',
                name: 'A limit',
                picture: 'First, a red line is painted around the glass. The whisky is poured up '
                    + 'to the line, and the bottle is lifted.',
                text: 'The red line is the limit of the glass. TigerStyle requires a limit on '
                    + 'everything, such as loops and queues.',
            },
            {
                heading: 'Use limits everywhere.',
                name: 'All glasses',
                picture: 'A row of glasses slides along the bar. Each glass has the same red line '
                    + 'and is filled up to the line.',
                text: 'Each glass is filled to the same line in the same time. A program with '
                    + 'fixed limits is also predictable.',
            },
        ],
    },
    {
        id: 'static-memory-allocation',
        name: 'Static memory allocation',
        part: 'safety',
        steps: [
            {
                heading: 'Allocate memory at startup.',
                name: 'Startup',
                picture: 'Drums and cymbals slide into place one after another around a drummer '
                    + 'with a round afro and dark glasses. Then he counts in with his sticks.',
                text: 'The drum kit is complete before the song begins. In TigerStyle, a program '
                    + 'reserves all memory at startup.',
            },
            {
                heading: 'Later allocation causes delays.',
                name: 'Allocation',
                picture: 'The drummer swings a stick at an empty stand. The music stops and the '
                    + 'lights dim until a cymbal flies in from the side. He hits it, and it flies '
                    + 'away again.',
                text: 'The band has to wait each time the drummer needs the cymbal. A program '
                    + 'also has to wait for new memory.',
            },
            {
                heading: 'The performance is predictable.',
                name: 'Static',
                picture: 'All the drums and cymbals are in place. The drummer plays without a '
                    + 'break.',
                text: 'The drummer can now play without a break. The program does not wait for '
                    + 'memory and cannot run out of it.',
            },
        ],
    },
    {
        id: 'assertions',
        name: 'Assertions',
        part: 'safety',
        steps: [
            {
                heading: 'Assert what you expect.',
                name: 'Positive',
                picture: 'A bass player in a hat is painted in blue and gold strokes on black. He '
                    + 'smokes a cigarette while he plays. The word Assertions is written in a '
                    + 'curve beside him.',
                text: 'An assertion verifies a condition at runtime. The paint represents the '
                    + 'positive space, which contains all values that you expect.',
            },
            {
                heading: 'Assert what you do not expect.',
                name: 'Negative',
                picture: 'The paint is dark. Violet smoke, lit from behind, fills the room except '
                    + 'for a black gap in the shape of the player and his bass.',
                text: 'The smoke represents the negative space, which contains all values that '
                    + 'should not occur. The gap has the shape of the player.',
            },
            {
                heading: 'Stop when an assertion fails.',
                name: 'Failure',
                picture: 'The painted arm has slipped off the player and hangs beside him. The '
                    + 'black gap in the smoke still shows the arm on the bass. The scene is '
                    + 'frozen.',
                text: 'The arm is not in the same position in the paint and in the smoke. The '
                    + 'program stops before the error can affect other data.',
            },
        ],
    },
    {
        id: 'logical-interfaces',
        name: 'Logical interfaces',
        part: 'safety',
        steps: [
            {
                heading: 'An interface should be simple.',
                name: 'Interface',
                picture: 'A woman in a swing dress leans on a glowing jukebox and presses a '
                    + 'button. The music starts and she sways to it.',
                text: 'The jukebox has only a few buttons. You can play a song without knowing '
                    + 'how the machine works.',
            },
            {
                heading: 'The details are hidden.',
                name: 'Inside',
                picture: 'Behind the glass of the jukebox, a motor moves one record out of a '
                    + 'stack and lifts it up. Then the needle is lowered.',
                text: 'A motor finds the record and lowers the needle. These steps can change '
                    + 'without affecting the buttons.',
            },
            {
                heading: 'Errors are reported clearly.',
                name: 'Error',
                picture: 'The motor lifts a cracked record, but the needle is not lowered. A lamp '
                    + 'with the words Pick another turns on, and the woman presses a different '
                    + 'button.',
                text: 'The jukebox does not play the cracked record. A lamp displays the error, '
                    + 'and you can select another song.',
            },
        ],
    },
    {
        id: 'dimensionality',
        name: 'Dimensionality',
        part: 'safety',
        steps: [
            {
                heading: 'Each option doubles the combinations.',
                name: 'Options',
                picture: 'A trumpeter plays a note, which is drawn as a broad ribbon. With each '
                    + 'valve, the number of ribbons doubles, until there are eight.',
                text: 'A trumpet valve has two positions. One valve allows two combinations, two '
                    + 'valves allow four and three valves allow eight.',
            },
            {
                heading: 'The caller handles each case.',
                name: 'Callers',
                picture: 'The eight ribbons wind behind three people at the bar, who look from '
                    + 'one side to the other.',
                text: 'If a function can return eight different results, the code that calls it '
                    + 'must handle all eight of them.',
            },
            {
                heading: 'Return the simplest type.',
                name: 'Return type',
                picture: 'The trumpeter plays one clear note. It reaches the bar as a single '
                    + 'broad ribbon, and the three people nod to it.',
                text: 'A yes or no answer is simpler than a number. A number is simpler than a '
                    + 'number that can be missing.',
            },
        ],
    },
    {
        id: 'zero-dependencies',
        name: 'Zero dependencies',
        part: 'safety',
        steps: [
            {
                heading: 'A dependency is a risk.',
                name: 'Dependency',
                picture: 'A saxophonist plays under a pink neon sign. The sign, the stage light, '
                    + 'the amplifier and the microphone are all connected to one cable.',
                text: 'The sign, the light and the microphone depend on one cable. Most software '
                    + 'also depends on external code.',
            },
            {
                heading: 'One failure affects all.',
                name: 'Failure',
                picture: 'A hand pulls the plug out of the wall. The amplifier, the light and the '
                    + 'sign turn off one after another.',
                text: 'If a dependency fails or is attacked, all of the software that uses it is '
                    + 'affected.',
            },
            {
                heading: 'Avoid dependencies.',
                name: 'None',
                picture: 'The saxophonist plays in the light of one candle. The sound is a wide '
                    + 'golden ribbon across the dark stage.',
                text: 'The saxophone does not need electricity. TigerBeetle only depends on its '
                    + 'programming language, Zig.',
            },
        ],
    },
    {
        id: 'zero-technical-debt',
        name: 'Zero technical debt',
        part: 'safety',
        steps: [
            {
                heading: 'A shortcut has a cost.',
                name: 'Shortcut',
                picture: 'A bartender adds a tally mark to the board behind the bar for each '
                    + 'drink that a customer orders.',
                text: 'The customer can drink now and pay later. A shortcut in the code also '
                    + 'saves time now and costs time later.',
            },
            {
                heading: 'The cost accumulates.',
                name: 'Debt',
                picture: 'The number of tally marks grows. They cover the board, the bar, the '
                    + 'customer and the rest of the room.',
                text: 'This cost is called technical debt. Each shortcut makes the next change '
                    + 'more difficult.',
            },
            {
                heading: 'Do not take shortcuts.',
                name: 'Paid',
                picture: 'The customer tosses a gold coin onto the bar, and the bartender wipes '
                    + 'the only tally mark off the board.',
                text: 'TigerStyle does not permit technical debt. Do the work correctly the first '
                    + 'time, while the code is new.',
            },
        ],
    },
    {
        id: 'primary-colors',
        name: 'Primary colors',
        part: 'performance',
        steps: [
            {
                heading: 'Make a sketch first.',
                name: 'Sketch',
                picture: 'A hand draws a trumpet, a bass, a piano and a drum kit on a napkin. The '
                    + 'band waits in the dark behind the table.',
                text: 'A back-of-the-envelope sketch estimates the performance of a design before '
                    + 'any code is written.',
            },
            {
                heading: 'There are four colors.',
                name: 'Resources',
                picture: 'The hand colors the four drawings. One after another, the musicians on '
                    + 'the stage light up, each in a single color.',
                text: 'The primary colors are the network, the disk, the memory and the CPU. Each '
                    + 'musician represents one of them.',
            },
            {
                heading: 'Compare their latency.',
                name: 'Latency',
                picture: 'The pen taps the napkin, and the four musicians start to play. The '
                    + 'drummer is first and the trumpeter is last.',
                text: 'Latency is the delay, and bandwidth is the amount of data per second. The '
                    + 'network has the highest latency.',
            },
        ],
    },
    {
        id: 'control-plane',
        name: 'Control plane, data plane',
        part: 'performance',
        steps: [
            {
                heading: 'Decisions take time.',
                name: 'Per note',
                picture: 'A bandleader in a white tailcoat points at one of four saxophonists at '
                    + 'a time. Each of them plays a single note and waits for the next signal.',
                text: 'The band waits for a signal before each note. A program is also slow if it '
                    + 'makes a decision for each item.',
            },
            {
                heading: 'Decide once per batch.',
                name: 'Per page',
                picture: 'The bandleader lowers the baton once. All four saxophonists play '
                    + 'together, and long ribbons with notes move across the stage while he '
                    + 'rests.',
                text: 'One signal now starts a page of notes. The control plane decides, and the '
                    + 'data plane processes the batch.',
            },
            {
                heading: 'Verify the batch first.',
                name: 'Checked',
                picture: 'The bandleader moves his baton down a page of notes, ticks off each '
                    + 'line and corrects one wrong note. Then the band plays the page quickly.',
                text: 'The bandleader checks the page before it is played. The control plane '
                    + 'verifies each batch only once.',
            },
        ],
    },
    {
        id: 'make-the-roads-bigger',
        name: 'Make the roads bigger',
        part: 'performance',
        steps: [
            {
                heading: 'Small requests are slow.',
                name: 'One lane',
                picture: 'A man in an overcoat waits at the curb on a wet street at night. The '
                    + 'only lane is jammed with cars, each with a single person inside.',
                text: 'Each car transports one person, and the road is full. Small requests to a '
                    + 'disk have the same problem.',
            },
            {
                heading: 'Increase the capacity early.',
                name: 'Six lanes',
                picture: 'The road becomes wider, one lane at a time. All the cars move now, and '
                    + 'their lights are long streaks.',
                text: 'Design for the expected load. With more lanes, more requests are processed '
                    + 'at the same time.',
            },
            {
                heading: 'Use large batches.',
                name: 'One bus',
                picture: 'The tour bus stops at the curb. The complete band is inside and moves '
                    + 'to the beat behind the lit windows.',
                text: 'A trip costs about the same with one person or with forty. TigerBeetle '
                    + 'processes data in large batches.',
            },
        ],
    },
    {
        id: 'zero-copy',
        name: 'Zero copy',
        part: 'performance',
        steps: [
            {
                heading: 'Store the data in its final format.',
                name: 'Format',
                picture: 'A gramophone plays a record. The wavy groove moves under the needle, '
                    + 'and a continuous line leaves the horn and writes the words zero copy.',
                text: 'The groove of a record has the shape of the sound. The gramophone can play '
                    + 'it directly, without a conversion.',
            },
            {
                heading: 'Each copy has a cost.',
                name: 'Copies',
                picture: 'Two more machines each record the previous one and play the recording. '
                    + 'The line becomes thinner and darker with each copy, and a couple in the '
                    + 'background barely dances.',
                text: 'Each machine records the previous one, and the sound becomes weaker. In a '
                    + 'program, each copy of the data uses time and memory bandwidth.',
            },
            {
                heading: 'Avoid unnecessary copies.',
                name: 'Direct',
                picture: 'The copying machines roll away. The line leads straight from the horn '
                    + 'into the room, and the couple dances from the back to the front.',
                text: 'The sound now reaches the room directly. A program should use the data '
                    + 'where it is stored, without a copy or a conversion.',
            },
        ],
    },
    {
        id: 'simplicity-and-elegance',
        name: 'Simplicity and elegance',
        part: 'experience',
        steps: [
            {
                heading: 'The first version is not simple.',
                name: 'First',
                picture: 'Feathers, ruffles, string lights and curtains almost cover a singer. '
                    + 'The picture is painted with hundreds of brush strokes in many colors.',
                text: 'The first version often has too many parts. The important parts and the '
                    + 'errors are difficult to find.',
            },
            {
                heading: 'Remove what is not necessary.',
                name: 'Revision',
                picture: 'The singer snaps her fingers. With each snap, a layer of brush strokes '
                    + 'falls off and forms a pile on the floor.',
                text: 'Simplicity is the result of many revisions. In this scene, each revision '
                    + 'removes a layer of brush strokes.',
            },
            {
                heading: 'A simple design is more reliable.',
                name: 'Simple',
                picture: 'The same singer stands at the microphone, drawn with a few cream brush '
                    + 'strokes in front of a deep blue light.',
                text: 'The first picture had 732 brush strokes. The singer and the microphone now '
                    + 'have 41. A design with fewer parts is easier to verify.',
            },
        ],
    },
    {
        id: 'nouns-and-verbs',
        name: 'Nouns and verbs',
        part: 'experience',
        steps: [
            {
                heading: 'The names are unclear.',
                name: 'Unclear',
                picture: 'A stagehand in the dark shines a flashlight on cases that hang on '
                    + 'ropes. The labels include tmp, misc_2 and thing. A cat on one of the cases '
                    + 'looks at the light.',
                text: 'The labels are tmp, misc_2 and thing. You have to open each case to find '
                    + 'out what is in it.',
            },
            {
                heading: 'Use descriptive names.',
                name: 'Descriptive',
                picture: 'The lights are on. One after another, the cases turn over and show '
                    + 'descriptive names, such as alto_horn and snare_drum.',
                text: 'Use a noun for a thing and a verb for an action, and do not abbreviate. A '
                    + 'good example is snare_drum.',
            },
            {
                heading: 'Put the main word first.',
                name: 'Order',
                picture: 'The stagehand pulls a rope, and the cases move up and down until the '
                    + 'drums hang above the horns. The names now begin with drum or horn.',
                text: 'The names drum_snare and horn_alto begin with the instrument family. '
                    + 'Related names are sorted together.',
            },
        ],
    },
    {
        id: 'biodigital-jazz',
        name: 'Biodigital jazz',
        part: 'experience',
        steps: [
            {
                heading: 'A tight beat.',
                name: 'Beat',
                picture: 'A drummer plays alone under a sign with the word JAZZ in light bulbs. '
                    + 'Each letter lights up for one of the drums.',
                text: 'TigerStyle describes software as engineering. Each letter of the sign '
                    + 'lights up for one drum, exactly on the beat.',
            },
            {
                heading: 'A rare groove.',
                name: 'Groove',
                picture: 'The rest of the band joins in, and the picture is now in color. Ribbons '
                    + 'of sound wind behind the sign and light the bulbs that they pass.',
                text: 'TigerStyle also describes software as art. The other musicians join in and '
                    + 'improvise over the beat.',
            },
            {
                heading: 'If you want to be remembered, be remarkable.',
                name: 'End',
                picture: 'All the people from the earlier scenes stand in a row, hand in hand, '
                    + 'and bow while confetti falls.',
                text: 'This is the last sentence of TigerStyle. The complete text is available at '
                    + 'tigerstyle.dev.',
            },
        ],
    },
]);
