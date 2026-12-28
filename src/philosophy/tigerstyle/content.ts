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
                picture: 'A match flares in the dark and lights a face in profile under a violet '
                    + 'hat. The smoker lights a cigarette, a lamp comes on behind them, and '
                    + 'the word TigerStyle is painted beside the thin smoke that rises.',
                text: 'TigerStyle is how the people behind TigerBeetle, a database that keeps '
                    + 'track of money, write software. Here are its fifteen rules, as one '
                    + 'night in a jazz club.',
            },
        ],
    },
    {
        id: 'power-of-ten',
        name: 'NASA’s Power of Ten',
        part: 'safety',
        steps: [
            {
                heading: 'Ten rules, one for each finger.',
                name: 'Ten',
                picture: 'A pianist in a teal suit and an orange hat, seen from above the piano. '
                    + 'One finger at a time presses a key, and ten strings light up.',
                text: 'Gerard Holzmann of NASA wrote ten rules for software that must never '
                    + 'fail. TigerStyle starts from them.',
            },
            {
                heading: 'Stiff at first.',
                name: 'Practice',
                picture: 'The pianist plays a slow scale. Each finger lifts high and comes down '
                    + 'on its own.',
                text: 'Holzmann compares the rules to a seat belt. At first they’re a little '
                    + 'uncomfortable, and every move takes thought.',
            },
            {
                heading: 'Then you can’t play without them.',
                name: 'Play',
                picture: 'The pianist plays freely. Both hands move across the keys and the '
                    + 'strings swing in many colors.',
                text: 'After a while they’re second nature. Not using them becomes unimaginable.',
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
                text: 'The glass is only so big. If nobody says when to stop, you find the '
                    + 'limit by making a mess.',
            },
            {
                heading: 'Say when.',
                name: 'A limit',
                picture: 'A red line is painted around the glass first. The whisky rises to the '
                    + 'line and the bottle lifts.',
                text: 'Draw the line before you pour. TigerStyle puts a limit on everything a '
                    + 'program does: how long it waits, how often it repeats, how much it holds.',
            },
            {
                heading: 'Every glass, every time.',
                name: 'Every glass',
                picture: 'A row of glasses slides along the bar. Each one has the same red line '
                    + 'and is filled exactly to it.',
                text: 'The same line on every glass. Nothing spills, and every pour takes the '
                    + 'same time, however long the night gets.',
            },
        ],
    },
    {
        id: 'static-memory-allocation',
        name: 'Static memory allocation',
        part: 'safety',
        steps: [
            {
                heading: 'Set it all up before the first beat.',
                name: 'Set up',
                picture: 'Drums and cymbals glide in one after another and stop around a '
                    + 'drummer with a round afro and dark glasses. Then he counts in with '
                    + 'his sticks.',
                text: 'A program needs memory the way a drummer needs drums. TigerStyle gets all '
                    + 'of it at the start and never asks for more.',
            },
            {
                heading: 'Fetching one later stops the music.',
                name: 'Fetch',
                picture: 'The drummer swings at an empty stand. The music stops and the lights '
                    + 'drop until a cymbal flies in from the side. He hits it and it flies '
                    + 'away again.',
                text: 'This cymbal has to be sent for every time he wants it. Everybody waits, '
                    + 'and one night it won’t come.',
            },
            {
                heading: 'Then you can just play.',
                name: 'Play',
                picture: 'Every drum and cymbal is in place. The drummer plays without a break.',
                text: 'Nothing is missing, so nothing can stop him. The last song goes exactly '
                    + 'as fast as the first.',
            },
        ],
    },
    {
        id: 'assertions',
        name: 'Assertions',
        part: 'safety',
        steps: [
            {
                heading: 'Say what should be there.',
                name: 'Paint',
                picture: 'A bass player in a hat, painted in blue and gold strokes on black, plays '
                    + 'while his cigarette smokes. The word Assertions curves up beside him.',
                text: 'Each stroke of paint states one thing the program expects to be true. '
                    + 'While it runs, it keeps checking that every one still is.',
            },
            {
                heading: 'Then say what shouldn’t.',
                name: 'Smoke',
                picture: 'The paint has gone dark. Violet smoke, lit from behind, fills the room '
                    + 'and leaves a black gap in the shape of the player and his bass.',
                text: 'Now the paint goes dark and the smoke lights up. Smoke marks every place '
                    + 'the player must not be, so the gap it leaves has to match the paint.',
            },
            {
                heading: 'If the two disagree, stop.',
                name: 'Both',
                picture: 'The painted arm has slipped off the player and hangs beside him, while '
                    + 'the black gap in the smoke still shows the arm on the bass. '
                    + 'Everything has stopped.',
                text: 'The paint says the arm has left the bass. The smoke says it hasn’t. '
                    + 'The program stops on that beat, before the mistake can spread.',
            },
        ],
    },
    {
        id: 'logical-interfaces',
        name: 'Logical interfaces',
        part: 'safety',
        steps: [
            {
                heading: 'A few buttons in front.',
                name: 'Buttons',
                picture: 'A woman in a swing dress leans on a glowing jukebox and presses a '
                    + 'button. The music starts and she sways to it.',
                text: 'Press a button and the song plays. That’s all anybody has to know to '
                    + 'use it.',
            },
            {
                heading: 'All the trouble stays inside.',
                name: 'Inside',
                picture: 'Behind the glass, a motor finds one record in a stack, swings it out, '
                    + 'lifts it up and lowers the needle.',
                text: 'Behind the glass a motor finds one record in the stack, lifts it and sets '
                    + 'the needle down. All that work sits behind one button.',
            },
            {
                heading: 'When something breaks, it says so.',
                name: 'Broken',
                picture: 'A cracked record comes up. The needle stays off it, a lamp reads '
                    + 'Pick another, and she presses a different button.',
                text: 'A cracked record never reaches the needle. The jukebox lights one lamp, '
                    + 'and you know what to do next.',
            },
        ],
    },
    {
        id: 'dimensionality',
        name: 'Dimensionality',
        part: 'safety',
        steps: [
            {
                heading: 'Every extra choice doubles the work.',
                name: 'Choices',
                picture: 'A trumpeter plays one broad note. Each valve he adds splits the '
                    + 'sound in two, until eight ribbons fan out of the horn.',
                text: 'A trumpet valve is either up or down. One valve gives two answers, two '
                    + 'give four and three give eight.',
            },
            {
                heading: 'Then everyone has to be ready for all of them.',
                name: 'Listeners',
                picture: 'The eight ribbons weave behind three people at the bar, who look '
                    + 'from one side to the other and cannot follow them all.',
                text: 'Whoever asks the question has to plan for every answer. So does whoever '
                    + 'asked them, and the extra work spreads.',
            },
            {
                heading: 'So give the simplest answer that works.',
                name: 'Answer',
                picture: 'The trumpeter plays one clear note. It reaches the bar as a single '
                    + 'broad ribbon and all three listeners nod along.',
                text: 'Yes or no beats a number. A number beats one that might be missing.',
            },
        ],
    },
    {
        id: 'zero-dependencies',
        name: 'Zero dependencies',
        part: 'safety',
        steps: [
            {
                heading: 'It all hangs on one plug.',
                name: 'Plugged in',
                picture: 'A saxophonist plays under a pink neon sign. The sign, the stage '
                    + 'light, the amplifier and the microphone all run through one cable.',
                text: 'Most software is built on other people’s software, which is built on '
                    + 'someone else’s. The whole chain has to hold.',
            },
            {
                heading: 'Somebody pulls it.',
                name: 'Pulled out',
                picture: 'A hand pulls the plug out of the wall. The amplifier, the light and '
                    + 'the sign go dark one after another.',
                text: 'One small part breaks or gets tampered with, far from the stage, and '
                    + 'everything after it stops.',
            },
            {
                heading: 'The saxophone keeps playing.',
                name: 'Unplugged',
                picture: 'By the light of one candle she plays on, and the golden sound fills '
                    + 'the dark stage.',
                text: 'So TigerBeetle brings in nothing from outside except its programming '
                    + 'language. The rest it writes itself.',
            },
        ],
    },
    {
        id: 'zero-technical-debt',
        name: 'Zero technical debt',
        part: 'safety',
        steps: [
            {
                heading: 'Put it on the tab.',
                name: 'One more',
                picture: 'A bartender chalks a line on the board behind the bar for every drink '
                    + 'a customer orders.',
                text: 'Skipping the hard part today feels free. It isn’t. It goes on the tab.',
            },
            {
                heading: 'The tab keeps growing.',
                name: 'Interest',
                picture: 'The chalk marks multiply. They spill off the board and cover the bar, '
                    + 'the customer and the whole room.',
                text: 'Programmers call this technical debt. Every shortcut makes the next job '
                    + 'slower, until the shortcuts are all you work on.',
            },
            {
                heading: 'Pay as you go.',
                name: 'Paid',
                picture: 'The customer flips a gold coin onto the bar and the bartender wipes the '
                    + 'one mark off the board.',
                text: 'TigerStyle does the job properly the first time, while it’s fresh. The '
                    + 'board stays clean and the work stays fast.',
            },
        ],
    },
    {
        id: 'primary-colors',
        name: 'Primary colors',
        part: 'performance',
        steps: [
            {
                heading: 'Sketch it on a napkin first.',
                name: 'Sketch',
                picture: 'A hand draws a trumpet, a bass, a piano and a drum kit on a bar napkin '
                    + 'while the band waits in the dark behind it.',
                text: 'Ten minutes with a pen shows roughly how fast a program can ever be, '
                    + 'before any of it is built.',
            },
            {
                heading: 'Four colors.',
                name: 'Colors',
                picture: 'The hand fills in the four drawings and one after another the players '
                    + 'light up, each in a single color.',
                text: 'Every program is mixed from the same four things: the network, the disk, '
                    + 'the memory and the processor.',
            },
            {
                heading: 'Two textures.',
                name: 'Textures',
                picture: 'The pen taps the napkin and the four players answer. The drums answer '
                    + 'at once, the trumpet last.',
                text: 'How much gets through at once, and how long you wait for the first of it. '
                    + 'If the processor answered in a second, the network would take most of a '
                    + 'week.',
            },
        ],
    },
    {
        id: 'control-plane',
        name: 'Control plane, data plane',
        part: 'performance',
        steps: [
            {
                heading: 'One nod per note is slow.',
                name: 'Each note',
                picture: 'A bandleader in white tails points at one of four saxophonists at a '
                    + 'time. Each plays a single note and waits for the next sign.',
                text: 'If the bandleader has to call every single note, the band spends the '
                    + 'night waiting to be told.',
            },
            {
                heading: 'One nod, a whole page.',
                name: 'Each page',
                picture: 'He brings the baton down once. All four play together and long ribbons '
                    + 'full of notes stream across the stage while he rests.',
                text: 'So hand them a page at a time. The bandleader decides once and the band '
                    + 'does the rest without him.',
            },
            {
                heading: 'Check it before the nod.',
                name: 'Checked',
                picture: 'The bandleader runs his baton down the page, ticks off every line and '
                    + 'fixes one wrong note. Then the band races through it.',
                text: 'There’s time to check a page before it starts and none once it’s '
                    + 'playing. After that the band can go flat out.',
            },
        ],
    },
    {
        id: 'make-the-roads-bigger',
        name: 'Make the roads bigger',
        part: 'performance',
        steps: [
            {
                heading: 'One lane, and everyone waits.',
                name: 'One lane',
                picture: 'A man in an overcoat waits at the curb on a wet street at night. The '
                    + 'only lane is jammed with cars, each with a single person inside.',
                text: 'Each car carries one person, and each one needs its own space and its own '
                    + 'turn. The street is full and hardly anybody moves.',
            },
            {
                heading: 'Build for the traffic that’s coming.',
                name: 'Six lanes',
                picture: 'The road widens lane by lane and the traffic turns into long streaks '
                    + 'of light, all moving at once.',
                text: 'Think of where things are going. Make room for many at once, and do it '
                    + 'before the jam.',
            },
            {
                heading: 'And fill the bus.',
                name: 'One bus',
                picture: 'The tour bus pulls up with the whole band inside, swinging together '
                    + 'behind lit windows.',
                text: 'A trip costs about the same with one person aboard or forty. TigerStyle '
                    + 'moves data in big loads, so every trip counts.',
            },
        ],
    },
    {
        id: 'zero-copy',
        name: 'Zero copy',
        part: 'performance',
        steps: [
            {
                heading: 'The groove is the music.',
                name: 'Groove',
                picture: 'A gramophone plays a record. The wavy groove runs under the needle, and '
                    + 'one unbroken line leaves the horn and writes the words zero copy.',
                text: 'A record holds a song in the exact shape the needle will play. Nothing has '
                    + 'to be looked up or translated on the way.',
            },
            {
                heading: 'Every copy costs something.',
                name: 'Copies',
                picture: 'Two more machines each record the one before and play it again. The '
                    + 'line gets thinner and dimmer, and a couple far away hardly dances.',
                text: 'Many programs copy their data again and again, and repack it at every stop. '
                    + 'Each copy uses up time and power that should have gone into the music.',
            },
            {
                heading: 'So go straight to the room.',
                name: 'Direct',
                picture: 'The copying machines roll away. The line runs straight from the horn '
                    + 'into the room, and the couple comes dancing from the back to the front.',
                text: 'TigerStyle keeps data in the shape it will be used in, and uses it right '
                    + 'where it is. No copies, no translation, just the music.',
            },
        ],
    },
    {
        id: 'simplicity-and-elegance',
        name: 'Simplicity and elegance',
        part: 'experience',
        steps: [
            {
                heading: 'The first try has everything in it.',
                name: 'Crowded',
                picture: 'A singer buried in feathers, ruffles, string lights and curtains, '
                    + 'painted with hundreds of brush strokes in every color.',
                text: 'That’s normal. But when everything shouts, nobody can find the song, and '
                    + 'nobody can see what’s wrong with it.',
            },
            {
                heading: 'So take things away.',
                name: 'Less',
                picture: 'The singer snaps her fingers. With every snap a layer of brush strokes '
                    + 'slips off and piles up on the floor.',
                text: 'Simple isn’t where you start. It’s where you get to, by going over the '
                    + 'work again and again.',
            },
            {
                heading: 'Until only the song is left.',
                name: 'Enough',
                picture: 'The same singer at the microphone, drawn with a few cream brush strokes '
                    + 'against a deep blue light.',
                text: 'The first picture took 732 brush strokes. The singer and her microphone '
                    + 'take 41. Fewer parts are easier to get right and much harder to break.',
            },
        ],
    },
    {
        id: 'nouns-and-verbs',
        name: 'Nouns and verbs',
        part: 'experience',
        steps: [
            {
                heading: 'What’s in the case?',
                name: 'Unknown',
                picture: 'A stagehand in the dark shines a flashlight over cases that hang on '
                    + 'ropes. The labels say tmp, misc_2 and thing, and a cat looks back.',
                text: 'One label says tmp, another says misc_2. Somebody knew what that meant '
                    + 'once. Now you have to open every case to find out.',
            },
            {
                heading: 'Write down what it is.',
                name: 'Names',
                picture: 'The lights are on. One after another the cases roll over and show real '
                    + 'names, such as alto_horn and snare_drum.',
                text: 'A noun for a thing, a verb for what it does, and whole words instead of '
                    + 'short forms. Nobody has to look inside.',
            },
            {
                heading: 'Put the main word first.',
                name: 'Order',
                picture: 'The stagehand hauls on a rope, and the cases rise and sink until drums '
                    + 'hang with drums and horns with horns.',
                text: 'The family comes first, then the detail. Drums hang with drums, horns with '
                    + 'horns, and you can read the whole rack at a glance.',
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
                picture: 'A drummer plays alone under a sign that spells JAZZ in light bulbs. '
                    + 'Each letter flashes for one of the drums.',
                text: 'Every stroke lands exactly where it should, and each letter answers to one '
                    + 'drum. Half of this work is engineering.',
            },
            {
                heading: 'A rare groove.',
                name: 'Groove',
                picture: 'The rest of the band joins in and brings all the colors. The tune winds '
                    + 'along behind the sign and lights the bulbs it passes.',
                text: 'Then the others come in, and nobody plays it the same way twice. The other '
                    + 'half is art.',
            },
            {
                heading: 'If you want to be remembered, be remarkable.',
                name: 'Show',
                picture: 'Everybody from the earlier scenes stands in a row, hand in hand, and '
                    + 'takes a bow while confetti falls.',
                text: 'That’s how TigerStyle ends, and so does the night. Go and make something '
                    + 'worth an encore.',
            },
        ],
    },
]);
