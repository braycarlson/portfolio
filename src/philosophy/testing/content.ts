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
    picture: 'Portrait of Brayden, the narrator, with blue eyes, wavy dark blonde hair, a short '
        + 'beard and a black sweater.',
});

export const PARTS: readonly { readonly id: Part; readonly name: string }[] = Object.freeze([
    { id: 'small', name: 'Fundamentals' },
    { id: 'generated', name: 'Randomized testing' },
    { id: 'whole', name: 'System testing' },
    { id: 'trust', name: 'Quality assurance' },
]);

export const PAGES: readonly Page[] = Object.freeze([
    {
        id: 'start',
        name: 'The Hunt',
        part: null,
        steps: [
            {
                heading: 'How I test software.',
                name: 'Start',
                picture: 'Angela walks along a stone path in an old forest at dusk, with a '
                    + 'lantern in her hand. Two cats trot beside her: Ellie, an orange tabby, and '
                    + 'Mamas, a chimera tortoiseshell. Paper lanterns on a rope light up as they '
                    + 'pass.',
                text: 'Angela, Ellie and Mamas are looking for bugs. Each lantern is a test. It '
                    + 'lights up when the test passes and turns red when it fails.',
            },
        ],
    },
    {
        id: 'why',
        name: 'Why test',
        part: null,
        steps: [
            {
                heading: 'All software contains bugs.',
                name: 'Bugs',
                picture: 'Angela, Ellie and Mamas wait on a lane between two small houses in the '
                    + 'forest. One of the houses has a red mushroom roof. Beetles run past them '
                    + 'in both directions.',
                text: 'The purpose of testing is to find the bugs before the users do.',
            },
            {
                heading: 'A test needs an expected result.',
                name: 'Test oracle',
                picture: 'A drawing of a beetle hangs on a mossy notice board. A real beetle runs '
                    + 'up to the board, stops below the drawing and runs away. Ellie looks at the '
                    + 'beetle and at the drawing, Angela points at the drawing, and a lantern '
                    + 'lights up.',
                text: 'The expected result must come from an independent source, such as a '
                    + 'specification. This source is called a test oracle.',
            },
        ],
    },
    {
        id: 'unit',
        name: 'Unit tests',
        part: 'small',
        steps: [
            {
                heading: 'Test one function in isolation.',
                name: 'Unit',
                picture: 'A mossy bank has five burrows, with a grey lantern above each one. A '
                    + 'beetle leaves the middle burrow. Ellie pounces on it, it bursts into '
                    + 'sparks and the lantern lights up.',
                text: 'A unit test verifies a single function or class. It prepares the input, '
                    + 'calls the function and compares the result with the expected value.',
            },
            {
                heading: 'Unit tests are fast.',
                name: 'Speed',
                picture: 'Ellie and Mamas gallop along the bank. At every burrow a beetle '
                    + 'bursts into sparks, and the lanterns light up one after another.',
                text: 'Unit tests do not use a network or a database. Hundreds of them can run in '
                    + 'one second, which makes it practical to run them after each change.',
            },
            {
                heading: 'A failure is easy to locate.',
                name: 'Failure',
                picture: 'The lanterns along the bank glow warm, except for one that glows red. A '
                    + 'beetle sits under the red lantern, and Ellie looks down at it.',
                text: 'A unit test covers a small amount of code. If the test fails, you know '
                    + 'which function to debug.',
            },
        ],
    },
    {
        id: 'boundaries',
        name: 'Boundary values',
        part: 'small',
        steps: [
            {
                heading: 'Test the limits of a range.',
                name: 'Limits',
                picture: 'Beetles leave the first and the last of the five burrows, but not the '
                    + 'three between them. Ellie catches one, Mamas the other, and the lanterns '
                    + 'at both ends light up.',
                text: 'Off-by-one errors occur at the first and the last value of a range. Test '
                    + 'these values first. The values between them are less likely to fail.',
            },
            {
                heading: 'Test values outside the range.',
                name: 'Outside',
                picture: 'Angela, Ellie and Mamas walk past the last burrow. A beetle crawls out '
                    + 'of a gap beyond the end of the bank, the lantern there turns red, and '
                    + 'Mamas catches it.',
                text: 'For example, test an empty list, a list with one item, a full list and a '
                    + 'list that exceeds its capacity. The last case is often overlooked.',
            },
        ],
    },
    {
        id: 'assertions',
        name: 'Assertions',
        part: 'small',
        steps: [
            {
                heading: 'Verify conditions at runtime.',
                name: 'Check',
                picture: 'There is a row of lanterns along a forest path. At each lantern, a '
                    + 'string with two small bells is tied across the path. A beetle runs into '
                    + 'the second string, the bells ring, the lantern turns red, and the cats '
                    + 'look up.',
                text: 'An assertion verifies that a condition is true. If the condition is false, '
                    + 'the program terminates immediately.',
            },
            {
                heading: 'Without assertions, errors spread.',
                name: 'Missing',
                picture: 'The strings are gone. The beetle runs past the lanterns, and they go '
                    + 'out behind it, until the last one turns red. Mamas runs after it.',
                text: 'An invalid value is passed from one function to the next. The program '
                    + 'fails later, in code that did not cause the error.',
            },
            {
                heading: 'Enable assertions in production.',
                name: 'Production',
                picture: 'The strings are tied across the path again, and all the lanterns are '
                    + 'lit. Ellie lies beside them, and Mamas dozes.',
                text: 'Assertions are not limited to tests. They remain enabled in production, '
                    + 'and they also detect errors during all other types of tests.',
            },
        ],
    },
    {
        id: 'doubles',
        name: 'Test doubles',
        part: 'small',
        steps: [
            {
                heading: 'A mock replaces a dependency.',
                name: 'Mock',
                picture: 'A flat beetle cut from cardboard slides back and forth on a workbench, '
                    + 'and the lantern lights up every time it reaches the end. A cat made of '
                    + 'straw sits beside the bench. Ellie looks up at the cardboard beetle and '
                    + 'tilts her head.',
                text: 'A mock verifies its calls and returns the values that you define. If a '
                    + 'value is wrong, the test can pass even though the code is broken.',
            },
            {
                heading: 'A fake is a working version.',
                name: 'Fake',
                picture: 'A brass wind-up beetle runs in a circle while its key turns. Ellie sits '
                    + 'in the middle of the circle and watches it.',
                text: 'A fake has the same interface as the real dependency, but it is simpler. '
                    + 'For example, it stores the data in memory instead of in a database.',
            },
            {
                heading: 'Run the same tests on both.',
                name: 'Both',
                picture: 'The wind-up beetle and a real beetle run side by side at the same '
                    + 'speed, and every lantern they pass lights up.',
                text: 'The behavior of a fake can differ from the real dependency. Run one set of '
                    + 'tests on both to verify that they behave in the same way.',
            },
        ],
    },
    {
        id: 'snapshots',
        name: 'Snapshot tests',
        part: 'small',
        steps: [
            {
                heading: 'Save the correct output.',
                name: 'Save',
                picture: 'A green bottle, a blue bottle and an orange jar stand on a bench, with '
                    + 'an old camera behind it. The camera flashes, a print comes out at the top, '
                    + 'and it slides along a line to its place. Mamas walks over and looks up at '
                    + 'it. Ellie washes her face.',
                text: 'A snapshot test saves the output of the code to a file. Each time the test '
                    + 'runs, the new output is compared with the file.',
            },
            {
                heading: 'Review each difference.',
                name: 'Review',
                picture: 'A beetle walks away with the orange jar on its back. The camera flashes '
                    + 'again, and a second print hangs beside the first. The jar is missing from '
                    + 'it, a red ring marks the gap, and the lantern turns red.',
                text: 'Snapshot tests are useful for long output, such as a web page. Review a '
                    + 'difference before you accept it, or you may save a bug in the snapshot.',
            },
        ],
    },
    {
        id: 'properties',
        name: 'Property-based tests',
        part: 'generated',
        steps: [
            {
                heading: 'Define a property of the code.',
                name: 'Property',
                picture: 'A beetle runs around the foot of a giant mushroom in a cave with a lake '
                    + 'and glowing crystals. It leaves a thin line of light behind it.',
                text: 'A property is true for all valid inputs. For example, sorting a list does '
                    + 'not remove any items. In this scene, a path must not cross the mushroom.',
            },
            {
                heading: 'Generate hundreds of inputs.',
                name: 'Inputs',
                picture: 'A hundred lines of light run past the mushroom on both sides. One of '
                    + 'them is red and goes straight through its foot.',
                text: 'The testing library generates random inputs and verifies the property for '
                    + 'each input. The red path is an input that fails.',
            },
            {
                heading: 'Shrinking reduces the input.',
                name: 'Shrink',
                picture: 'The long red line gets shorter and straighter step by step, until only '
                    + 'a short piece at the foot of the mushroom is left.',
                text: 'The library removes parts of the input as long as the test still fails. In '
                    + 'this scene, a path of 26 steps is reduced to one step.',
            },
        ],
    },
    {
        id: 'fuzzing',
        name: 'Fuzzing',
        part: 'generated',
        steps: [
            {
                heading: 'Run the program with invalid data.',
                name: 'Input',
                picture: 'A rock face in the cave has a wooden door and nineteen dark windows. '
                    + 'Angela throws scraps of paper through the brass letterbox, and two of the '
                    + 'windows light up.',
                text: 'A fuzzer sends random bytes and damaged files to a program, thousands of '
                    + 'times per second. It records each input that causes a crash.',
            },
            {
                heading: 'Coverage guides the fuzzer.',
                name: 'Coverage',
                picture: 'With every scrap another window lights up, from the bottom row to the '
                    + 'top. Ellie watches the windows.',
                text: 'Each window represents a part of the code. If an input executes new code, '
                    + 'the fuzzer saves the input and creates variations of it.',
            },
            {
                heading: 'Save the input that crashes.',
                name: 'Crash',
                picture: 'High up in the rock, one window turns red, and all the others go dark.',
                text: 'The fuzzer found an input that a developer is unlikely to write by hand. '
                    + 'Add it to the test suite to detect the bug if it occurs again.',
            },
        ],
    },
    {
        id: 'models',
        name: 'Reference models',
        part: 'generated',
        steps: [
            {
                heading: 'Write a reference model.',
                name: 'Model',
                picture: 'Angela, Ellie and Mamas are on a stone path by the lake, with two '
                    + 'beetles in front of them. The still water reflects them and the two '
                    + 'beetles. Ellie looks down at her reflection.',
                text: 'A reference model is a second implementation that is slow but easy to '
                    + 'verify. Both implementations must return the same result for the same '
                    + 'input.',
            },
            {
                heading: 'Compare the results.',
                name: 'Results',
                picture: 'There are two beetles on the stones and three in the reflection. Ellie '
                    + 'looks down at them, Angela holds up her lantern, and the one above turns '
                    + 'red.',
                text: 'If the results differ, at least one of the implementations has a bug. You '
                    + 'can test with any input, because the model provides the expected result.',
            },
        ],
    },
    {
        id: 'simulation',
        name: 'Deterministic simulation',
        part: 'generated',
        steps: [
            {
                heading: 'Simulate the environment.',
                name: 'Events',
                picture: 'A large round clock stands on a pillar of rock in the cave. Its wheels '
                    + 'turn, its pendulum swings, and lanterns glow on a rope beside it.',
                text: 'The network, the disks and the clock are simulated in a single process. '
                    + 'The test controls each event that occurs in the simulation.',
            },
            {
                heading: 'Simulated time runs faster.',
                name: 'Speed',
                picture: 'The hands of the clock turn fast while day and night alternate behind '
                    + 'it. Beetles run past, and lanterns turn red and then warm again.',
                text: 'The simulation does not have to wait for a real clock. It can run years of '
                    + 'operation in hours, with frequent crashes, lost messages and disk '
                    + 'failures.',
            },
            {
                heading: 'Each failure is reproducible.',
                name: 'Seed',
                picture: 'A beetle flies into a wheel, the clock stops and the lanterns turn red. '
                    + 'Then the clock runs backwards and starts again, and the same beetle flies '
                    + 'into the wheel at the same time as before.',
                text: 'All random events are generated from one number, which is called the seed. '
                    + 'To reproduce a failure, run the simulation again with the same seed.',
            },
        ],
    },
    {
        id: 'swarm',
        name: 'Swarm testing',
        part: 'generated',
        steps: [
            {
                heading: 'Disable features at random.',
                name: 'Random',
                picture: 'The picture shows the same place in the cave on six days. The lanterns '
                    + 'are out on one day, there is mist on another, and the crystals are dark on '
                    + 'a third. On some days there are no beetles.',
                text: 'If a test uses all features in each run, the runs are similar. Swarm '
                    + 'testing disables some of the features at random in each run.',
            },
            {
                heading: 'Disabled features can reveal bugs.',
                name: 'Queue',
                picture: 'The lanterns are out and both cats have gone to sleep. A crowd of '
                    + 'beetles slowly fills the path around them, and Angela holds up her lantern '
                    + 'to see.',
                text: 'For example, a queue overflows only if the items are not removed. A test '
                    + 'that always removes the items does not find this bug.',
            },
        ],
    },
    {
        id: 'integration',
        name: 'Integration tests',
        part: 'whole',
        steps: [
            {
                heading: 'Each component passes its tests.',
                name: 'Unit',
                picture: 'It is morning in a harbor town. A small drawbridge over a canal has two '
                    + 'halves, and each of them goes down and up on its own. Ellie waits on the '
                    + 'quay with a sealed letter in her mouth, Angela waits beside her, and Mamas '
                    + 'stands up and stretches.',
                text: 'The unit tests verify each component separately. They do not verify that '
                    + 'the components work together.',
            },
            {
                heading: 'The components are incompatible.',
                name: 'Mismatch',
                picture: 'Both halves of the bridge are down, and the right one is lower than the '
                    + 'left. The lantern between them is red. Ellie stops at the edge with the '
                    + 'letter, and Angela points at the gap.',
                text: 'For example, one component sends a distance in meters, and the other '
                    + 'expects feet. An integration test detects this error.',
            },
            {
                heading: 'Test with the real dependencies.',
                name: 'Real',
                picture: 'The halves meet, the lantern turns warm, and Ellie carries the letter '
                    + 'across the bridge. Mamas and Angela follow her.',
                text: 'Use the real database and the real file system where possible. Errors are '
                    + 'often caused by an incorrect assumption about the other component.',
            },
        ],
    },
    {
        id: 'end-to-end',
        name: 'End-to-end tests',
        part: 'whole',
        steps: [
            {
                heading: 'Test a complete workflow.',
                name: 'Workflow',
                picture: 'Mamas trots past the houses with a sealed letter in her mouth, and '
                    + 'Angela and Ellie walk with her. Each lantern lights up as the letter '
                    + 'passes. The last lantern hangs over a green door.',
                text: 'An end-to-end test uses the system in the same way as a user. The letter '
                    + 'represents a request, which passes through all of the components.',
            },
            {
                heading: 'Write only a few end-to-end tests.',
                name: 'Cost',
                picture: 'The letter leans against the green door under a bright lantern. Mamas '
                    + 'sits beside it, and Angela crouches down to pet her. Mamas closes her '
                    + 'eyes. Ellie washes her face.',
                text: 'End-to-end tests are slow, and a failure does not show which component is '
                    + 'broken. I use them only for the most important workflows.',
            },
        ],
    },
    {
        id: 'smoke',
        name: 'Smoke tests',
        part: 'whole',
        steps: [
            {
                heading: 'Verify that the software starts.',
                name: 'Pass',
                picture: 'A row of houses stands by the water. One after another, smoke rises '
                    + 'from the chimneys and a lantern lights up under each gable.',
                text: 'A smoke test verifies the basic functions of the software, such as loading '
                    + 'the first page. The result is available in seconds.',
            },
            {
                heading: 'Stop if a smoke test fails.',
                name: 'Fail',
                picture: 'Two chimneys smoke. The third one stays cold and its lantern is red. '
                    + 'The houses after it are dark.',
                text: 'If the software does not start, the remaining tests cannot pass. Skip them '
                    + 'and fix the problem first.',
            },
        ],
    },
    {
        id: 'load',
        name: 'Load tests',
        part: 'whole',
        steps: [
            {
                heading: 'Increase the load until failure.',
                name: 'Stress',
                picture: 'One beetle runs across the harbor square, then two, then four, until '
                    + 'more than a hundred run across it at the same time. One lantern turns red '
                    + 'and then the others go out.',
                text: 'A stress test increases the number of requests until the system fails. It '
                    + 'measures the maximum load and shows which component fails first.',
            },
            {
                heading: 'Run a normal load for hours.',
                name: 'Soak',
                picture: 'A continuous line of beetles crosses the square. Some of the beetles '
                    + 'stop there, and at sunset the square is full of them. Ellie washes her '
                    + 'face.',
                text: 'A soak test runs the system under a normal load for several hours. It '
                    + 'detects problems that develop slowly, such as a memory leak.',
            },
        ],
    },
    {
        id: 'faults',
        name: 'Fault injection',
        part: 'whole',
        steps: [
            {
                heading: 'Cause failures on purpose.',
                name: 'Fault',
                picture: 'There is a storm over the harbor. The wind blows the lanterns out until '
                    + 'only the one in Angela’s hand still burns, and she holds it up. Ellie and '
                    + 'Mamas stand with their ears up.',
                text: 'Fault injection tests how the system responds to a failure. For example, '
                    + 'terminate a process during a write, fill the disk or disconnect the '
                    + 'network.',
            },
            {
                heading: 'Verify that the system recovers.',
                name: 'Recovery',
                picture: 'The storm is over and the sun shines. The lanterns come back on from '
                    + 'left to right. Ellie washes her face, and Mamas looks up at the lanterns.',
                text: 'Disks, processes and networks also fail in production. Verify that the '
                    + 'system continues to operate and that no data is lost.',
            },
        ],
    },
    {
        id: 'concurrency',
        name: 'Concurrency tests',
        part: 'whole',
        steps: [
            {
                heading: 'Two threads use one resource.',
                name: 'Race',
                picture: 'A garden wall has a small door that is wide enough for one beetle. The '
                    + 'beetles walk through it one after another. Then two arrive at the same '
                    + 'time and are stuck, and the lantern over the door turns red.',
                text: 'A race condition depends on the order in which the threads run. The '
                    + 'incorrect order can be so rare that the test passes a thousand times.',
            },
            {
                heading: 'Test all possible orders.',
                name: 'Orders',
                picture: 'The same two beetles walk to the door six times, once for each possible '
                    + 'order of their steps. Lines of light show their paths. Of the six lanterns '
                    + 'above, two turn warm and four turn red. Angela writes each one down.',
                text: 'The test controls which thread runs next and executes each possible order. '
                    + 'In this scene, four of the six orders fail.',
            },
        ],
    },
    {
        id: 'performance',
        name: 'Performance tests',
        part: 'whole',
        steps: [
            {
                heading: 'Measure the same work repeatedly.',
                name: 'Measure',
                picture: 'A golden pendulum swings under a stone arch. Ellie gallops past, and a '
                    + 'small flag shows how far she got in one swing. The flags of several runs '
                    + 'stand close together. Angela takes notes.',
                text: 'Run the same work on the same machine many times. The results vary, and a '
                    + 'single measurement is not reliable.',
            },
            {
                heading: 'A slower result is a failure.',
                name: 'Limit',
                picture: 'This time, Ellie trots. When the pendulum is back, a red flag marks how '
                    + 'far she got. It is far behind the other flags, and the lantern on the '
                    + 'limit post turns red.',
                text: 'A change can pass all other tests and still take twice as long to run. '
                    + 'Define a limit, and fail the test when the limit is exceeded.',
            },
        ],
    },
    {
        id: 'exploratory',
        name: 'Exploratory testing',
        part: 'whole',
        steps: [
            {
                heading: 'Test without a script.',
                name: 'Explore',
                picture: 'Ellie stands on a low wall by the water and rubs her head against a '
                    + 'bottle. It rocks and moves closer to the edge.',
                text: 'A person uses the software and tries unexpected actions. Exploratory '
                    + 'testing finds bugs that are not covered by the automated tests.',
            },
            {
                heading: 'Add an automated test.',
                name: 'Automate',
                picture: 'The bottle falls and breaks. Ellie looks down at the pieces, looks up '
                    + 'and washes her face. A new lantern lights up above her, and Angela writes '
                    + 'it down.',
                text: 'Write an automated test for each bug that you find. You do not have to '
                    + 'search for the same bug again.',
            },
        ],
    },
    {
        id: 'coverage',
        name: 'Coverage',
        part: 'trust',
        steps: [
            {
                heading: 'Coverage finds untested code.',
                name: 'Untested',
                picture: 'Trails of paw prints cross a field of snow at night, except for one '
                    + 'round patch. Mamas stops in front of the patch, light draws a ring around '
                    + 'it, and a beetle looks out from behind the ice in the middle. Angela '
                    + 'points at it.',
                text: 'Code coverage measures which lines are executed by the tests. The snow '
                    + 'without tracks represents lines that are not executed.',
            },
            {
                heading: 'Executed code can contain bugs.',
                name: 'Executed',
                picture: 'Mamas walks across the patch, past the beetle, and lies down to doze. '
                    + 'The beetle walks away behind her.',
                text: 'A line can be executed by a test that does not verify the result. Code '
                    + 'coverage of 100 percent does not mean that the code is correct.',
            },
        ],
    },
    {
        id: 'mutation',
        name: 'Mutation testing',
        part: 'trust',
        steps: [
            {
                heading: 'Add a bug to the code.',
                name: 'Mutant',
                picture: 'There is a row of burrows under a snowy bank at night. A beetle leaves '
                    + 'one of them and walks past Mamas and Ellie, who are both asleep.',
                text: 'For example, a mutation testing tool replaces a plus with a minus. The '
                    + 'changed code is called a mutant. At least one test should fail.',
            },
            {
                heading: 'The tests do not detect the bug.',
                name: 'Survived',
                picture: 'The beetle sits down in front of the sleeping cats. Every lantern still '
                    + 'glows warm.',
                text: 'If all tests pass, the mutant has survived. The changed line is executed, '
                    + 'but the tests do not verify its result.',
            },
            {
                heading: 'Add the missing test.',
                name: 'Killed',
                picture: 'The same beetle leaves the burrow again. This time Mamas is awake and '
                    + 'catches it, and Angela cheers.',
                text: 'Write a test that verifies the result, and run it against the same mutant. '
                    + 'The test now fails, which means that the mutant is killed.',
            },
        ],
    },
    {
        id: 'flaky',
        name: 'Flaky tests',
        part: 'trust',
        steps: [
            {
                heading: 'A flaky test is not consistent.',
                name: 'Flaky',
                picture: 'One lantern in the row flickers between warm and red. Ellie looks up at '
                    + 'it. The burrow below it is empty.',
                text: 'A flaky test passes and fails with the same code. Common causes are race '
                    + 'conditions, the system clock and the order of the tests.',
            },
            {
                heading: 'Flaky tests are ignored.',
                name: 'Ignored',
                picture: 'The lantern is red again. Ellie washes her face, and a beetle walks '
                    + 'past behind her, directly under the lantern.',
                text: 'Developers run a flaky test again until it passes, and they can miss a '
                    + 'real failure. Fix a flaky test in the same way as any other bug.',
            },
        ],
    },
    {
        id: 'regression',
        name: 'Regression tests',
        part: 'trust',
        steps: [
            {
                heading: 'Reproduce the bug with a test.',
                name: 'Fix',
                picture: 'Mamas catches a beetle at a burrow with a dark lantern. The lantern '
                    + 'lights up and joins the row. Angela writes down where it was.',
                text: 'Before I fix a bug, I write a test that reproduces it. The test fails at '
                    + 'first. When it passes, I know that the bug is fixed.',
            },
            {
                heading: 'The same bug can return.',
                name: 'Regression',
                picture: 'A beetle looks out of the same burrow again. The lantern above it '
                    + 'turns red at once, Mamas looks up and Angela points at it.',
                text: 'A later change can introduce the same bug again. The regression test '
                    + 'fails, and the bug is detected immediately.',
            },
        ],
    },
    {
        id: 'types',
        name: 'Types and static checks',
        part: 'trust',
        steps: [
            {
                heading: 'Detect errors without running code.',
                name: 'Types',
                picture: 'A wooden grating closes a stone gate in the snow. Most beetles do not '
                    + 'fit between the bars and turn around, but a small one walks through. Ellie '
                    + 'looks down at it.',
                text: 'A type checker analyzes the source code and reports type errors. The '
                    + 'errors are found before the first test runs.',
            },
            {
                heading: 'Enable stricter checks.',
                name: 'Linter',
                picture: 'More bars rise between the old ones. The small beetles do not fit '
                    + 'through either, and Ellie falls asleep in front of the gate.',
                text: 'Additional static checks detect more kinds of errors. I fix the cause of '
                    + 'each warning and do not disable the check.',
            },
        ],
    },
    {
        id: 'pipeline',
        name: 'Continuous integration',
        part: 'trust',
        steps: [
            {
                heading: 'Run all tests for each change.',
                name: 'Pass',
                picture: 'Seven lanterns light up one by one in front of a closed gate. After the '
                    + 'last one, the grating sinks into the ground and golden light shines '
                    + 'through the gate. Ellie runs into the light, and Angela cheers.',
                text: 'Continuous integration runs the tests on a separate machine. A change can '
                    + 'only be merged if all tests pass.',
            },
            {
                heading: 'A failed test blocks the change.',
                name: 'Fail',
                picture: 'One of the seven lanterns glows red and the gate stays shut. Ellie sits '
                    + 'in front of it and looks up at the lantern.',
                text: 'If a test fails, either the code or the test is wrong. I find the cause '
                    + 'first. I do not modify a test only to make it pass.',
            },
        ],
    },
    {
        id: 'evening',
        name: 'Conclusion',
        part: null,
        steps: [
            {
                heading: 'No single test finds all bugs.',
                name: 'Limits',
                picture: 'A camp in the snow has a fire, a tent and a row of lanterns, and there '
                    + 'are northern lights in the sky. The last beetle walks away into the dark, '
                    + 'and Angela waves it goodbye. Ellie watches it and then washes her face.',
                text: 'Tests can show that a program has bugs, but they cannot prove that it has '
                    + 'none. Each type of test finds bugs that the other types do not detect.',
            },
            {
                heading: 'Tests make changes safe.',
                name: 'Confidence',
                picture: 'Ellie and Mamas sleep by the fire. Angela sits beside them with her '
                    + 'eyes closed, and all the lanterns are lit.',
                text: 'If a later change introduces a bug, the tests detect it before the '
                    + 'software is released.',
            },
        ],
    },
]);
