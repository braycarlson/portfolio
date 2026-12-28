export type Part = 'generated' | 'small' | 'trust' | 'whole';

export interface Page {
    readonly id: string;
    readonly name: string;
    readonly part: Part | null;
    readonly steps: readonly PageStep[];
}

export interface PageStep {
    readonly heading: string;
    readonly name: string;
    readonly picture: string;
    readonly text: string;
}

export const NARRATOR = Object.freeze({
    name: 'Brayden',
    picture: 'Brayden, who tells the story: blue eyes, wavy dark blonde hair, a short beard and a '
        + 'black sweater.',
});

export const PARTS: readonly { readonly id: Part; readonly name: string }[] = Object.freeze([
    { id: 'small', name: 'Small tests' },
    { id: 'generated', name: 'Generated tests' },
    { id: 'whole', name: 'The whole system' },
    { id: 'trust', name: 'Tests you can trust' },
]);

export const PAGES: readonly Page[] = Object.freeze([
    {
        id: 'start',
        name: 'The Hunt',
        part: null,
        steps: [
            {
                heading: 'Three go looking for bugs.',
                name: 'Start',
                picture: 'An old forest at dusk. Angela walks along a stone path with a lantern '
                    + 'in her hand, and two cats trot beside her: Ellie, an orange tabby, and '
                    + 'Mamas, a chimera tortoiseshell. Paper lanterns on a rope light up as they '
                    + 'pass.',
                text: 'This is how I test software, told as a journey through one evening, one '
                    + 'morning and one night. The world is the program and the beetles are its '
                    + 'bugs. Angela knows what’s right and brings the light. Ellie and Mamas do '
                    + 'the catching.',
            },
        ],
    },
    {
        id: 'why',
        name: 'Why test',
        part: null,
        steps: [
            {
                heading: 'Every program has bugs.',
                name: 'Bugs',
                picture: 'A lane between two small houses in the forest, one with a red mushroom '
                    + 'roof. Angela, Ellie and Mamas wait in the middle of it while beetles run '
                    + 'past them in both directions.',
                text: 'You don’t get to choose whether they’re there, only whether you find them '
                    + 'before somebody else does.',
            },
            {
                heading: 'Know what you’re looking for.',
                name: 'The drawing',
                picture: 'A drawing of a beetle hangs on a mossy notice board. A real beetle '
                    + 'comes along, stops below the drawing and runs off again. Ellie looks from '
                    + 'one to the other, Angela points at the drawing, and a lantern lights up.',
                text: 'A test runs the code and compares what it gets with what’s right. That '
                    + 'answer has to come from somewhere else. A test that repeats the code it '
                    + 'checks can only agree with it.',
            },
        ],
    },
    {
        id: 'unit',
        name: 'Unit tests',
        part: 'small',
        steps: [
            {
                heading: 'One burrow, one bug.',
                name: 'One',
                picture: 'A mossy bank with five burrows and a grey lantern above each one. A '
                    + 'beetle comes out of the middle burrow, Ellie pounces on it, it bursts into '
                    + 'sparks and the lantern lights up.',
                text: 'A unit test checks one small piece on its own. It sets the scene, calls the '
                    + 'code once and compares the result with what it should be.',
            },
            {
                heading: 'Fast enough to run all the time.',
                name: 'In a row',
                picture: 'Ellie and Mamas gallop along the bank. At every burrow a beetle '
                    + 'bursts into sparks, and the lanterns light up one after another.',
                text: 'There’s no network, no database and no clock to wait for. Hundreds finish '
                    + 'in a second, so you can run them after every change.',
            },
            {
                heading: 'A failure points at one burrow.',
                name: 'Red',
                picture: 'The lanterns along the bank glow warm, except for one that glows red. '
                    + 'Under it sits a beetle, and Ellie looks down at it.',
                text: 'Because each test checks so little, a red one tells you where to look. You '
                    + 'don’t have to search the whole forest.',
            },
        ],
    },
    {
        id: 'boundaries',
        name: 'Boundary values',
        part: 'small',
        steps: [
            {
                heading: 'Bugs like the ends.',
                name: 'Ends',
                picture: 'Five burrows in the bank. Beetles come out of the first and the last, '
                    + 'and none out of the three between them. Ellie catches one, Mamas the '
                    + 'other, and the lanterns at both ends light up.',
                text: 'Most mistakes with a range are made at one of its ends. So test the first '
                    + 'value and the last one, and don’t spend much time on the middle.',
            },
            {
                heading: 'Then go one too far.',
                name: 'One more',
                picture: 'All three go on past the last burrow. A beetle squeezes out beyond the '
                    + 'end of the bank, the lantern there turns red, and Mamas catches it.',
                text: 'An empty list, one item, a full list, one more than full. The last is the '
                    + 'case nobody planned for, and it’s often the one that breaks.',
            },
        ],
    },
    {
        id: 'assertions',
        name: 'Assertions',
        part: 'small',
        steps: [
            {
                heading: 'A string across the path.',
                name: 'Strings',
                picture: 'A forest path with a lantern at every few steps. At each one a string '
                    + 'with two small bells is tied across the path. A beetle runs into the '
                    + 'second string, the bells ring, the lantern turns red, and the cats look '
                    + 'up.',
                text: 'An assertion says what has to be true at one point in the code. If it '
                    + 'isn’t, the program stops right there, next to the mistake.',
            },
            {
                heading: 'Without one, it keeps running.',
                name: 'No strings',
                picture: 'The strings are gone. The beetle runs on past every lantern, and they '
                    + 'go out behind it, until the last one turns red. Mamas runs after it.',
                text: 'A wrong value travels from function to function. By the time something '
                    + 'breaks, the cause is far behind.',
            },
            {
                heading: 'Leave them up.',
                name: 'Always',
                picture: 'Strings hang across the path again, and all the lanterns are lit. Ellie '
                    + 'lies beside them, and Mamas dozes.',
                text: 'Assertions aren’t only for tests. They stay on in production, and every '
                    + 'other kind of test sets them off.',
            },
        ],
    },
    {
        id: 'doubles',
        name: 'Test doubles',
        part: 'small',
        steps: [
            {
                heading: 'A mock does what it was told.',
                name: 'Mock',
                picture: 'A flat beetle cut from cardboard slides back and forth on a workbench, '
                    + 'and the lantern lights up every time it reaches the end. A cat made of '
                    + 'straw sits beside the bench. Ellie looks up at the cardboard beetle and '
                    + 'tilts her head.',
                text: 'It returns the answers you wrote down and checks that it was called. If you '
                    + 'wrote down the wrong answer, the test still passes.',
            },
            {
                heading: 'A fake works.',
                name: 'Fake',
                picture: 'A brass wind-up beetle runs in a circle by itself, its key turning. '
                    + 'Ellie sits in the middle and looks around after it.',
                text: 'It’s a small version of the real thing that keeps everything in memory. The '
                    + 'code can’t tell the difference, and there’s nothing to install or clean up.',
            },
            {
                heading: 'Give both the same test.',
                name: 'Both',
                picture: 'The wind-up beetle and a real beetle run the same way side by side, in '
                    + 'step, and every lantern they pass lights up.',
                text: 'A fake can drift away from what it stands in for. One set of tests, run '
                    + 'against the fake and the real one, keeps them alike.',
            },
        ],
    },
    {
        id: 'snapshots',
        name: 'Snapshot tests',
        part: 'small',
        steps: [
            {
                heading: 'Take a picture when it’s right.',
                name: 'Picture',
                picture: 'Three bottles stand on a bench, and an old camera stands behind it. The '
                    + 'camera flashes, a print comes out at the top, and it rides along a line to '
                    + 'its place. Mamas walks over and looks up at it. Ellie washes her face.',
                text: 'A snapshot test stores the whole output once. Every later run is compared '
                    + 'with that copy.',
            },
            {
                heading: 'Then spot the difference.',
                name: 'Compare',
                picture: 'A beetle sneaks away with the orange jar on its back. The camera '
                    + 'flashes again, and a second print hangs beside the first. The jar is '
                    + 'missing in it, a red ring marks the gap, and the lantern turns red.',
                text: 'It suits output that’s long and hard to describe, such as a page or a '
                    + 'report. Read every difference before you accept it, or you’ll store the '
                    + 'bug.',
            },
        ],
    },
    {
        id: 'properties',
        name: 'Property-based tests',
        part: 'generated',
        steps: [
            {
                heading: 'Write down a rule, not an example.',
                name: 'Rule',
                picture: 'A cave with a lake and glowing crystals. A beetle runs around the foot '
                    + 'of a giant mushroom and leaves a thin line of light behind it.',
                text: 'Sorting never loses an item. Whatever you save, you can load again. A rule '
                    + 'like that holds for every input. Here it’s that no path goes through the '
                    + 'mushroom.',
            },
            {
                heading: 'The machine makes up the rest.',
                name: 'A hundred',
                picture: 'A hundred lines of light run past the mushroom on both sides. One of '
                    + 'them is red and goes straight through its foot.',
                text: 'It tries hundreds of inputs that nobody would think of writing down: empty, '
                    + 'enormous, upside down. One of them breaks the rule.',
            },
            {
                heading: 'Then it makes the failure small.',
                name: 'Smaller',
                picture: 'The long red line gets shorter and straighter step by step, until one '
                    + 'short piece at the foot of the mushroom is left.',
                text: 'It keeps cutting away whatever isn’t needed to fail. A path of twenty-six '
                    + 'steps comes back as one, and then you can see the mistake.',
            },
        ],
    },
    {
        id: 'fuzzing',
        name: 'Fuzzing',
        part: 'generated',
        steps: [
            {
                heading: 'Push junk through the letterbox.',
                name: 'Junk',
                picture: 'A rock face in the cave with a wooden door and nineteen dark windows. '
                    + 'Scraps of paper fly from Angela’s hands through the brass letterbox, and '
                    + 'two of the windows light up.',
                text: 'A fuzzer feeds a program broken files, cut-off text and random bytes, '
                    + 'thousands of times a second, and waits for it to fall over.',
            },
            {
                heading: 'Keep what lights a new window.',
                name: 'New light',
                picture: 'With every scrap another window lights up, from the bottom row to the '
                    + 'top. Ellie follows them with her eyes.',
                text: 'It watches which code each input reaches. Anything that gets somewhere new '
                    + 'is kept and changed a little more, so the next one gets further in.',
            },
            {
                heading: 'And then one turns red.',
                name: 'Crash',
                picture: 'High up in the rock one window turns red, and all the others go dark.',
                text: 'Nobody would have written that input by hand. It’s kept with the tests, so '
                    + 'it’s tried every time from then on.',
            },
        ],
    },
    {
        id: 'models',
        name: 'Reference models',
        part: 'generated',
        steps: [
            {
                heading: 'Write it twice.',
                name: 'Two',
                picture: 'The three stand on a stone path by the lake with two beetles in front '
                    + 'of them. The still water shows the same three and the same two beetles. '
                    + 'Ellie looks down at herself.',
                text: 'Once fast, for real use, and once so simple that it’s plainly right. Both '
                    + 'get the same input, and both have to give the same answer.',
            },
            {
                heading: 'The water shows three.',
                name: 'Different',
                picture: 'Two beetles on the stones and three in the water. Ellie looks down at '
                    + 'them, Angela holds up her lantern, and the one above turns red.',
                text: 'When they disagree, one of them is wrong. You don’t need to know the right '
                    + 'answer beforehand, so you can ask about any input you like.',
            },
        ],
    },
    {
        id: 'simulation',
        name: 'Deterministic simulation',
        part: 'generated',
        steps: [
            {
                heading: 'Put the whole world in a clock.',
                name: 'Clock',
                picture: 'A great round clock on a pillar of rock in the cave. Its wheels turn, '
                    + 'its pendulum swings, and lanterns glow on a rope beside it.',
                text: 'The network, the disks and time itself are simulated in one process. '
                    + 'Nothing happens in there that the test didn’t decide.',
            },
            {
                heading: 'Run years in an hour.',
                name: 'Fast',
                picture: 'The hands race around the clock face while day and night change behind '
                    + 'it. Beetles hurry past, and lanterns turn red and recover.',
                text: 'There’s no real time to wait for. Machines crash, messages get lost and '
                    + 'disks go bad far more often than in any real year.',
            },
            {
                heading: 'The same seed, the same day.',
                name: 'Again',
                picture: 'A beetle flies into a wheel, the clock stops and the lanterns turn red. '
                    + 'Then everything runs backwards, and the same beetle comes again at the '
                    + 'same moment.',
                text: 'Every random choice comes from one number. When something breaks, you run '
                    + 'that number again and it breaks in exactly the same way.',
            },
        ],
    },
    {
        id: 'swarm',
        name: 'Swarm testing',
        part: 'generated',
        steps: [
            {
                heading: 'Every day leaves something out.',
                name: 'Days',
                picture: 'The same place in the cave on six days. On one the lanterns are out, on '
                    + 'another there’s mist, on a third the crystals are dark, and on some the '
                    + 'beetles stay home.',
                text: 'If each run does a bit of everything, the runs all look alike. So each one '
                    + 'turns some features off at random.',
            },
            {
                heading: 'Some bugs only come when it’s quiet.',
                name: 'Quiet',
                picture: 'The lanterns are out and both cats have gone to sleep. A crowd of '
                    + 'beetles slowly fills the path around them, and Angela holds up her lantern '
                    + 'to see.',
                text: 'A queue overflows only if nobody empties it. As long as every run also '
                    + 'empties it, you never see that happen.',
            },
        ],
    },
    {
        id: 'integration',
        name: 'Integration tests',
        part: 'whole',
        steps: [
            {
                heading: 'Each half works.',
                name: 'Halves',
                picture: 'A harbor town in the morning. A small drawbridge over a canal has two '
                    + 'halves, and each of them goes down and up on its own. Ellie waits on the '
                    + 'quay with a sealed letter in her mouth, Angela waits beside her, and Mamas '
                    + 'gets up to stretch.',
                text: 'Both sides pass their own tests. Nobody has put them together yet.',
            },
            {
                heading: 'Together they don’t meet.',
                name: 'The gap',
                picture: 'Both halves are down, and the right one lies lower than the left. The '
                    + 'lantern between them is red. Ellie stops at the edge with the letter, and '
                    + 'Angela points at the gap.',
                text: 'One side sends meters and the other reads feet. Each is right on its own, '
                    + 'so only a test of both finds it.',
            },
            {
                heading: 'Now walk over it.',
                name: 'Across',
                picture: 'The halves meet, the lantern turns warm, and Ellie carries the letter '
                    + 'across. Mamas and Angela follow her.',
                text: 'Use the real parts wherever you can: the real database, the real file. The '
                    + 'mistake is often in what you believed about the other side.',
            },
        ],
    },
    {
        id: 'end-to-end',
        name: 'End-to-end tests',
        part: 'whole',
        steps: [
            {
                heading: 'Carry one letter through the town.',
                name: 'Letter',
                picture: 'Mamas trots past the houses with a sealed letter in her mouth, and '
                    + 'Angela and Ellie walk with her. Each lantern lights up as the letter '
                    + 'passes. The last one hangs over a green door.',
                text: 'It goes in where a user would and comes out at the other end, through every '
                    + 'part on the way.',
            },
            {
                heading: 'A few of them are enough.',
                name: 'Few',
                picture: 'The letter leans at the green door under a bright lantern. Mamas sits '
                    + 'beside it, and Angela crouches down to pet her. Mamas closes her eyes. '
                    + 'Ellie washes her face.',
                text: 'They’re slow, and when one fails it doesn’t say where. I keep them for the '
                    + 'paths that must never break and leave the rest to smaller tests.',
            },
        ],
    },
    {
        id: 'smoke',
        name: 'Smoke tests',
        part: 'whole',
        steps: [
            {
                heading: 'First see if there’s smoke.',
                name: 'Smoke',
                picture: 'A row of houses by the water. One after another, smoke rises from the '
                    + 'chimneys and a lantern lights up under each gable.',
                text: 'Does it start? Does the first page open? A smoke test asks only that, and '
                    + 'the answer comes in seconds.',
            },
            {
                heading: 'If one is cold, stop there.',
                name: 'Cold',
                picture: 'Two chimneys smoke. The third one stays cold and its lantern is red. '
                    + 'The houses after it stay dark.',
                text: 'There’s no use running a thousand tests against something that didn’t '
                    + 'start.',
            },
        ],
    },
    {
        id: 'load',
        name: 'Load tests',
        part: 'whole',
        steps: [
            {
                heading: 'Double it until something gives.',
                name: 'Double',
                picture: 'One beetle runs across the harbor square, then two, then four, until '
                    + 'more than a hundred pour over the stones at once. One lantern turns red '
                    + 'and then the others go out.',
                text: 'Everything works with one user. A load test finds out how many it takes, '
                    + 'and which part goes first.',
            },
            {
                heading: 'Then leave it running all day.',
                name: 'All day',
                picture: 'A steady line of beetles crosses the square. Now and then one stays '
                    + 'behind, and by sunset the square is full of them. Ellie is busy washing '
                    + 'her face.',
                text: 'A soak test keeps an ordinary load on for hours. If every request leaves a '
                    + 'little behind, this is how you see it.',
            },
        ],
    },
    {
        id: 'faults',
        name: 'Fault injection',
        part: 'whole',
        steps: [
            {
                heading: 'Blow the lanterns out yourself.',
                name: 'Storm',
                picture: 'A storm over the harbor. Gust after gust blows the lanterns out until '
                    + 'only the one in Angela’s hand still burns, and she holds it up. Ellie and '
                    + 'Mamas stand tall with their ears up.',
                text: 'Kill a process in the middle of a write. Fill the disk, cut the network. Do '
                    + 'it on purpose, on an ordinary day.',
            },
            {
                heading: 'Then see who comes back.',
                name: 'Back',
                picture: 'The storm is over and the sun is out. The lanterns come back on from '
                    + 'left to right. Ellie washes her face and Mamas looks up at the lights.',
                text: 'Parts will fail, so that isn’t the question. You want to know whether the '
                    + 'rest goes on, and whether anything was lost.',
            },
        ],
    },
    {
        id: 'concurrency',
        name: 'Concurrency tests',
        part: 'whole',
        steps: [
            {
                heading: 'Two bugs, one door.',
                name: 'Door',
                picture: 'A garden wall with a door just big enough for one beetle. Again and '
                    + 'again one goes in after the other. Then two arrive together and get stuck, '
                    + 'and the lantern over the door turns red.',
                text: 'Two threads want the same thing. Usually one is a moment earlier and all '
                    + 'goes well, so you can run such a test a thousand times and learn nothing.',
            },
            {
                heading: 'Try every order.',
                name: 'Orders',
                picture: 'The same two beetles go again, once for each order in which they can '
                    + 'look and go in. Their paths are drawn in light. Of the six lanterns above, '
                    + 'two turn warm and four turn red. Angela writes each one down.',
                text: 'Don’t wait for bad luck. Let the test decide who moves next, and go through '
                    + 'the orders one by one.',
            },
        ],
    },
    {
        id: 'performance',
        name: 'Performance tests',
        part: 'whole',
        steps: [
            {
                heading: 'Run the same way every day.',
                name: 'Same way',
                picture: 'A golden pendulum swings under a stone arch. Ellie gallops past, and a '
                    + 'small flag shows how far she got in one swing. The flags stand close '
                    + 'together. Angela takes notes.',
                text: 'The same work on the same machine, many times over. One measurement tells '
                    + 'you very little.',
            },
            {
                heading: 'Slower is broken too.',
                name: 'Slower',
                picture: 'Today Ellie only trots. When the pendulum is back, a red flag marks how '
                    + 'far she got. It stands well short of the others, and the lantern on the '
                    + 'limit post turns red.',
                text: 'A change can pass every other test and still take twice as long. Put a '
                    + 'limit on it, and let the test fail when it’s crossed.',
            },
        ],
    },
    {
        id: 'exploratory',
        name: 'Exploratory testing',
        part: 'whole',
        steps: [
            {
                heading: 'What happens if I push this?',
                name: 'Push',
                picture: 'Ellie stands on a low wall by the water and rubs her head against a '
                    + 'bottle. It rocks and moves closer to the edge.',
                text: 'Nobody wrote this one down. Someone who knows the system sits down with it '
                    + 'and tries things that no script would.',
            },
            {
                heading: 'Then write it down.',
                name: 'Down',
                picture: 'The bottle falls and breaks. Ellie looks down at the pieces, looks up '
                    + 'as if nothing had happened, and washes her face. A new lantern lights up '
                    + 'above her, and Angela writes it down.',
                text: 'Whatever turns up becomes an ordinary test, so nobody has to find it twice.',
            },
        ],
    },
    {
        id: 'coverage',
        name: 'Coverage',
        part: 'trust',
        steps: [
            {
                heading: 'Fresh snow is code nobody ran.',
                name: 'Fresh snow',
                picture: 'A field of snow at night with trails of paw prints across it. Only one '
                    + 'round patch has none. Mamas stops in front of it, light draws a ring '
                    + 'around it, and a beetle looks out from behind the ice in the middle. '
                    + 'Angela points at it.',
                text: 'Coverage shows which lines ran during the tests. What it’s good for is '
                    + 'finding the ones that never did.',
            },
            {
                heading: 'Tracks don’t mean anybody looked.',
                name: 'Tracks',
                picture: 'Mamas walks across the patch, right past the beetle, and lies down to '
                    + 'doze. The beetle strolls away behind her.',
                text: 'A line can run without anything checking the result. A hundred percent '
                    + 'says that somebody was everywhere, and nothing about bugs.',
            },
        ],
    },
    {
        id: 'mutation',
        name: 'Mutation testing',
        part: 'trust',
        steps: [
            {
                heading: 'Let a bug in on purpose.',
                name: 'Let in',
                picture: 'A row of burrows under a snowy bank at night. A beetle walks out of one '
                    + 'of them, past Mamas and Ellie, who are both asleep.',
                text: 'Change the code a little, a plus to a minus, and run the tests. At least '
                    + 'one of them should fail.',
            },
            {
                heading: 'Nobody noticed.',
                name: 'Survived',
                picture: 'The beetle sits down in front of the sleeping cats. Every lantern still '
                    + 'glows warm.',
                text: 'If they all still pass, the change has survived. That line runs, but no '
                    + 'test cares what it does.',
            },
            {
                heading: 'Now somebody does.',
                name: 'Caught',
                picture: 'The same beetle comes out again. This time Mamas is awake and catches '
                    + 'it, and Angela cheers.',
                text: 'Add the missing check, let the same bug in again, and see that it’s caught. '
                    + 'This tests the tests.',
            },
        ],
    },
    {
        id: 'flaky',
        name: 'Flaky tests',
        part: 'trust',
        steps: [
            {
                heading: 'On, off, and nothing changed.',
                name: 'Flicker',
                picture: 'One lantern in the row flickers between warm and red. Ellie looks up at '
                    + 'it. The burrow below it is empty.',
                text: 'A flaky test passes and fails on the same code. The cause can be a race, a '
                    + 'clock, or whichever test ran before it.',
            },
            {
                heading: 'Soon nobody looks up.',
                name: 'Ignored',
                picture: 'The lantern is red again. Ellie washes her face, and behind her a '
                    + 'beetle walks past right under the light.',
                text: 'People run it again until it’s green, and that works until the day it’s '
                    + 'real. So a flaky test gets fixed like any other bug.',
            },
        ],
    },
    {
        id: 'regression',
        name: 'Regression tests',
        part: 'trust',
        steps: [
            {
                heading: 'Every bug leaves a lantern.',
                name: 'Lantern',
                picture: 'Mamas catches a beetle at a burrow with a dark lantern. The lantern '
                    + 'lights up and joins the row. Angela writes down where it was.',
                text: 'Before I fix a bug I write the test that shows it. First it fails, then the '
                    + 'fix makes it pass, and I can say why.',
            },
            {
                heading: 'They do come back.',
                name: 'Again',
                picture: 'A beetle looks out of the same burrow again. The lantern above it '
                    + 'turns red at once, Mamas looks up and Angela points at it.',
                text: 'Old bugs return when somebody tidies up code they don’t know well. The test '
                    + 'remembers what happened.',
            },
        ],
    },
    {
        id: 'types',
        name: 'Types and static checks',
        part: 'trust',
        steps: [
            {
                heading: 'Some never get in.',
                name: 'Bars',
                picture: 'A wooden grating closes a stone gate in the snow. Beetles come up to '
                    + 'it, don’t fit between the bars and turn around, except for a small one '
                    + 'that slips through. Ellie looks down after it.',
                text: 'A type checker reads the code without running it. A whole kind of mistake '
                    + 'stops there, before any test has started.',
            },
            {
                heading: 'Put the bars closer together.',
                name: 'Closer',
                picture: 'More bars rise between the old ones. The small beetles are stopped too, '
                    + 'and Ellie falls asleep in front of the gate.',
                text: 'Every check you switch on is a test you don’t have to write. A warning gets '
                    + 'fixed, not silenced.',
            },
        ],
    },
    {
        id: 'pipeline',
        name: 'Continuous integration',
        part: 'trust',
        steps: [
            {
                heading: 'It opens when every lantern burns.',
                name: 'All',
                picture: 'Seven lanterns light up one by one in front of a closed gate. With the '
                    + 'last one the grating sinks into the ground, golden light falls through, '
                    + 'and Ellie runs into it. Angela cheers.',
                text: 'All of these tests run on every change, on a machine that isn’t mine. '
                    + 'Nothing gets in until they pass.',
            },
            {
                heading: 'One red one keeps it shut.',
                name: 'Red',
                picture: 'One of the seven lanterns glows red and the gate stays shut. Ellie sits '
                    + 'in front of it and looks up at the lantern.',
                text: 'When a test fails, either the code is wrong or the test is. I find out '
                    + 'which and say why. I never bend a test to get the gate open.',
            },
        ],
    },
    {
        id: 'evening',
        name: 'Evening',
        part: null,
        steps: [
            {
                heading: 'No test finds every bug.',
                name: 'Many kinds',
                picture: 'A camp in the snow under the northern lights, with a fire, a tent, and '
                    + 'a row of lanterns. The last beetle slips away into the dark, and Angela '
                    + 'waves it goodbye. Ellie looks after it and then washes her face.',
                text: 'Tests show the bugs that are there. They can’t show that there are none. '
                    + 'That’s why there are so many kinds, and each finds what the others miss.',
            },
            {
                heading: 'But you can sleep.',
                name: 'Sleep',
                picture: 'Ellie and Mamas sleep by the fire. Angela sits beside them with her '
                    + 'eyes closed, and every lantern keeps burning.',
                text: 'The code can change tomorrow. If something breaks, you’ll hear about it '
                    + 'before anybody else does.',
            },
        ],
    },
]);
