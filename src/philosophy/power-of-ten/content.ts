import type { Part, Scene } from '@/philosophy/outline';

export interface PageStep {
    readonly name: string;
    readonly picture: string;
    readonly sentence: string;
}

export interface PageLink {
    readonly href: string;
    readonly label: string;
}

export interface Page {
    readonly id: string;
    readonly kind: 'closing' | 'opening' | 'rule';
    readonly lead: string;
    readonly links: readonly PageLink[];
    readonly name: string;
    readonly steps: readonly PageStep[];
}

const OPENING: Page = Object.freeze({
    id: '',
    kind: 'opening',
    lead: 'In 2006, Gerard Holzmann of NASA’s Jet Propulsion Laboratory published ten rules for '
        + 'safety-critical C code. The rules are easy to remember, and a tool can check them.',
    links: [],
    name: 'The Power of Ten',
    steps: [
        {
            name: 'The path',
            picture: 'Ten stepping stones in dark water lead to a glowing glass bowl. '
                + 'A white ball hops from one stone to the next.',
            sentence: 'Each stone is one of the rules.',
        },
    ],
});

const CONTROL_FLOW: Page = Object.freeze({
    id: 'control-flow',
    kind: 'rule',
    lead: 'Rule 1: use simple control flow, with no `goto`, no `setjmp` or `longjmp` and no '
        + 'direct or indirect recursion.',
    links: [],
    name: 'Control flow',
    steps: [
        {
            name: 'Sequence',
            picture: 'A straight row of stepping stones leads to a glowing glass bowl. A white '
                + 'ball hops along the row, one stone after the other.',
            sentence: 'The ball is the flow of control, and the stones are statements. You can '
                + 'see which statement is next.',
        },
        {
            name: 'Jumps',
            picture: 'The same stones are scattered over the water. The ball jumps back and forth '
                + 'between them in long arcs.',
            sentence: 'With `goto` or `longjmp`, the next statement can be far away. You have to '
                + 'trace each jump.',
        },
        {
            name: 'Undefined',
            picture: 'The ball jumps to a place without a stone and falls into the water.',
            sentence: 'If `longjmp` jumps back into a function that has already returned, the '
                + 'behavior is undefined.',
        },
        {
            name: 'No recursion',
            picture: 'The stones are in a straight row again, and the ball reaches the bowl.',
            sentence: 'Without recursion, the call graph is acyclic, which helps an analyzer '
                + 'prove that execution is bounded.',
        },
    ],
});

const LOOP_BOUNDS: Page = Object.freeze({
    id: 'loop-bounds',
    kind: 'rule',
    lead: 'Rule 2: give all loops a fixed upper bound. The rule is violated if a tool cannot '
        + 'prove the bound statically.',
    links: [],
    name: 'Loop bounds',
    steps: [
        {
            name: 'No bound',
            picture: 'A ring of stones surrounds a glowing glass bowl. A white ball hops around '
                + 'the ring and does not reach the bowl.',
            sentence: 'This loop has no bound and does not terminate. It is only permitted in a '
                + 'program such as a scheduler.',
        },
        {
            name: 'A bound',
            picture: 'The ring is now a spiral that ends at the bowl. Each stone sinks after the '
                + 'ball has used it. At the end of the spiral, the ball drops into the bowl.',
            sentence: 'All other loops need a bound, such as a loop over a linked list. Return an '
                + 'error if it is exceeded.',
        },
        {
            name: 'A proof',
            picture: 'The stones of the spiral rise again one after another, and the ball starts '
                + 'from the beginning.',
            sentence: 'You can count the stones in advance. An analyzer must be able to count the '
                + 'iterations in the same way.',
        },
    ],
});

const DYNAMIC_MEMORY: Page = Object.freeze({
    id: 'dynamic-memory',
    kind: 'rule',
    lead: 'Rule 3: do not allocate memory dynamically after initialization. Allocators are '
        + 'unpredictable, and errors such as memory leaks are common.',
    links: [],
    name: 'Dynamic memory',
    steps: [
        {
            name: 'On demand',
            picture: 'White balls hop onto a wooden raft, one after another. The raft sinks lower '
                + 'into the water with each ball.',
            sentence: 'Each ball represents a call to `malloc`. The code does not limit the '
                + 'number of calls.',
        },
        {
            name: 'Out of memory',
            picture: 'One more ball lands on the raft, and the raft sinks with all the balls.',
            sentence: 'The next call requests more memory than is available, and the program '
                + 'crashes.',
        },
        {
            name: 'A pool',
            picture: 'There are six balls in the six round seats of a raft. A seventh ball waits '
                + 'on a stone until one of them hops off to the bowl.',
            sentence: 'This program allocates six slots at startup. When all slots are in use, '
                + 'the next ball has to wait.',
        },
        {
            name: 'Reuse',
            picture: 'All six seats are occupied. One ball hops off to the bowl, and the next '
                + 'ball moves into its seat.',
            sentence: 'The slots are reused, and memory usage is fixed. Without recursion, the '
                + 'stack also has a provable bound.',
        },
    ],
});

const FUNCTION_LENGTH: Page = Object.freeze({
    id: 'function-length',
    kind: 'rule',
    lead: 'Rule 4: a function must fit on one sheet of paper. With one statement per line, the '
        + 'limit is about 60 lines.',
    links: [],
    name: 'Function length',
    steps: [
        {
            name: 'Screens',
            picture: 'A long row of stones leads into the dark. One of the stones is missing.',
            sentence: 'This function is several screens long, and one of its statements is '
                + 'missing.',
        },
        {
            name: 'The defect',
            picture: 'A white ball hops along the row, reaches the gap and falls into the water.',
            sentence: 'You cannot see the complete function. The defect is only found when the '
                + 'code is executed.',
        },
        {
            name: 'One page',
            picture: 'The same stones are arranged in short rows, like lines on a page. The gap '
                + 'is easy to see, and a new stone fills it.',
            sentence: 'If the function fits on one page, the missing statement is easy to find.',
        },
        {
            name: 'One unit',
            picture: 'The ball follows the short rows to the bowl.',
            sentence: 'A function of this length is a logical unit that you can understand and '
                + 'verify separately.',
        },
    ],
});

const ASSERTIONS: Page = Object.freeze({
    id: 'assertions',
    kind: 'rule',
    lead: 'Rule 5: use at least two assertions per function on average. They detect errors at '
        + 'runtime and must not have side effects.',
    links: [],
    name: 'Assertions',
    steps: [
        {
            name: 'Check',
            picture: 'A tall stone wall with a round hole stands in dark water. '
                + 'Behind it, ten stepping stones lead to a glowing glass bowl.',
            sentence: 'The wall is an assertion that verifies a precondition. The code after it '
                + 'only works with a ball.',
        },
        {
            name: 'Holds',
            picture: 'A white ball passes through the round hole, crosses the ten stones and '
                + 'lands in the glass bowl, which glows brighter.',
            sentence: 'The condition is true, and execution continues.',
        },
        {
            name: 'Fails',
            picture: 'A white cube has hit the wall and is stuck in the round hole. The cube is '
                + 'cracked, and the corners that do not fit break off.',
            sentence: 'The condition is false for a cube. The function returns an error to its '
                + 'caller.',
        },
        {
            name: 'Missing',
            picture: 'The wall is gone. The cube has crossed the ten stones and smashed the glass '
                + 'bowl, and the light has gone out.',
            sentence: 'Without the assertion, the cube is accepted, and the failure occurs ten '
                + 'statements later.',
        },
        {
            name: 'Density',
            picture: 'Two stone walls, each with the same round hole, stand along the ten stones '
                + 'that lead to the glowing glass bowl.',
            sentence: 'Use more assertions to detect more defects. A check such as `assert(true)` '
                + 'does not count.',
        },
    ],
});

const SCOPE: Page = Object.freeze({
    id: 'scope',
    kind: 'rule',
    lead: 'Rule 6: declare data in the smallest scope possible. Code cannot corrupt an object '
        + 'that is not in scope.',
    links: [],
    name: 'Scope',
    steps: [
        {
            name: 'Global',
            picture: 'A white ball lies on a stone in the middle of a path. Other balls jump over '
                + 'it.',
            sentence: 'The ball in the middle is a global variable. All functions can modify it.',
        },
        {
            name: 'Corrupted',
            picture: 'One of the passing balls hits the ball in the middle and knocks it into the '
                + 'water.',
            sentence: 'One function corrupts the value. You have to check all statements that '
                + 'assign to the variable.',
        },
        {
            name: 'Local',
            picture: 'The ball is now inside four low walls, away from the path. The other balls '
                + 'pass without touching it.',
            sentence: 'The variable is now local to one function. The other functions cannot '
                + 'reference it.',
        },
        {
            name: 'Diagnosis',
            picture: 'One of the four walls is lowered. The ball hops out, follows the path and '
                + 'lands in the bowl.',
            sentence: 'If the value is incorrect, only a few statements can be the cause.',
        },
    ],
});

const RETURN_VALUES: Page = Object.freeze({
    id: 'return-values',
    kind: 'rule',
    lead: 'Rule 7: check the return value of all non-void functions and the parameters inside '
        + 'each function. This is possibly the most violated rule.',
    links: [],
    name: 'Return values',
    steps: [
        {
            name: 'A call',
            picture: 'One stone in the row repeatedly rises out of the water and sinks again. A '
                + 'white ball crosses it while it is up.',
            sentence: 'This stone represents a function call that can fail. It succeeds most of '
                + 'the time.',
        },
        {
            name: 'Unchecked',
            picture: 'A ball jumps while the stone is under water and falls in.',
            sentence: 'This caller ignores the return value and continues after the call has '
                + 'failed.',
        },
        {
            name: 'Checked',
            picture: 'A ball waits in front of the gap until the stone has risen, and then '
                + 'crosses to the bowl.',
            sentence: 'This caller checks the return value and only continues if the call was '
                + 'successful.',
        },
        {
            name: 'Ignored',
            picture: 'The ball lies in the glowing glass bowl at the end of the row.',
            sentence: 'To ignore a return value on purpose, cast it to `(void)`. An example is '
                + 'the result of `printf`.',
        },
    ],
});

const PREPROCESSOR: Page = Object.freeze({
    id: 'preprocessor',
    kind: 'rule',
    lead: 'Rule 8: use the preprocessor only for header files and simple macros. Do not use token '
        + 'pasting, variable argument lists or recursive macro calls.',
    links: [],
    name: 'Preprocessor',
    steps: [
        {
            name: 'Source',
            picture: 'A long stone screen hides the middle of the path. A white ball hops behind '
                + 'the screen.',
            sentence: 'The screen represents the preprocessor, which modifies the code before it '
                + 'is compiled.',
        },
        {
            name: 'Expansion',
            picture: 'A cube comes out from behind the screen and smashes the glass bowl.',
            sentence: 'The result can differ from what the source code suggests. It is also '
                + 'difficult for a tool to analyze.',
        },
        {
            name: 'No macro',
            picture: 'The screen is gone. The ball is visible on each stone of the path and lands '
                + 'in the bowl.',
            sentence: 'Without the macro, the code that you read is the code that is compiled.',
        },
        {
            name: 'Conditional',
            picture: 'The ball lies in the glowing glass bowl at the end of the open path.',
            sentence: 'Limit conditional compilation as well. Ten directives can produce 1,024 '
                + 'versions of the code to test.',
        },
    ],
});

const POINTERS: Page = Object.freeze({
    id: 'pointers',
    kind: 'rule',
    lead: 'Rule 9: use only one level of dereferencing, and do not hide it in a macro or '
        + '`typedef`. Do not use function pointers.',
    links: [],
    name: 'Pointers',
    steps: [
        {
            name: 'One level',
            picture: 'Light from the glass bowl passes through a small hole in a wall, and a '
                + 'round mirror reflects it onto a white ball.',
            sentence: 'The mirror is a pointer, and the light is the value. This is one level of '
                + 'dereferencing.',
        },
        {
            name: 'Four levels',
            picture: 'Four mirrors reflect the beam one after another before it reaches the ball.',
            sentence: 'You have to follow four pointers to find the data. A static analyzer has '
                + 'the same problem.',
        },
        {
            name: 'Changed',
            picture: 'A ball hits one of the mirrors and turns it slightly. The beam misses the '
                + 'next mirror, and the white ball is dark.',
            sentence: 'When one pointer in the chain changes, the last dereference reads the '
                + 'wrong data.',
        },
        {
            name: 'Functions',
            picture: 'A single mirror reflects the beam onto the ball again.',
            sentence: 'Function pointers can prevent a tool from proving that the code does not '
                + 'use recursion.',
        },
    ],
});

const WARNINGS: Page = Object.freeze({
    id: 'warnings',
    kind: 'rule',
    lead: 'Rule 10: compile with all warnings enabled from the first day of development, and run '
        + 'a static analyzer daily. Both should report zero warnings.',
    links: [],
    name: 'Warnings',
    steps: [
        {
            name: 'Warning',
            picture: 'One of the stones has a thin crack. A white ball can still cross it.',
            sentence: 'The compiler reports a warning for this line. The code still works, and '
                + 'the warning is ignored.',
        },
        {
            name: 'Dismissed',
            picture: 'More balls cross the stone. The crack becomes longer and wider each time a '
                + 'ball lands on it.',
            sentence: 'The developers assume that the warning is invalid, and the defect remains '
                + 'in the code.',
        },
        {
            name: 'Failure',
            picture: 'The stone breaks in two under a ball, and the ball slides into the '
                + 'water.',
            sentence: 'The code fails much later, and the developers find out that the warning '
                + 'was valid.',
        },
        {
            name: 'Zero',
            picture: 'A new stone is in place, and a ball crosses it and reaches the bowl.',
            sentence: 'Fix all warnings. If a warning is incorrect, rewrite the code until the '
                + 'tool no longer reports it.',
        },
    ],
});

const CLOSING: Page = Object.freeze({
    id: 'all-ten',
    kind: 'closing',
    lead: 'The rules make it easier to verify code. Holzmann compares them to a seat belt, which '
        + 'is a little uncomfortable at first and later becomes second nature.',
    links: [
        { href: 'https://spinroot.com/gerard/pdf/P10.pdf', label: 'The original paper' },
        { href: '/', label: 'Brayden Carlson' },
    ],
    name: 'All ten',
    steps: [
        {
            name: 'The path',
            picture: 'A white ball crosses all ten stones, and the stones that it has crossed are '
                + 'lit. It lands in the glass bowl, which glows brighter.',
            sentence: '',
        },
    ],
});

export const RULES: readonly Page[] = Object.freeze([
    CONTROL_FLOW,
    LOOP_BOUNDS,
    DYNAMIC_MEMORY,
    FUNCTION_LENGTH,
    ASSERTIONS,
    SCOPE,
    RETURN_VALUES,
    PREPROCESSOR,
    POINTERS,
    WARNINGS,
]);

export const PAGES: readonly Page[] = Object.freeze([OPENING, ...RULES, CLOSING]);
export const PARTS: readonly Part[] = Object.freeze([{ id: 'rule', name: 'The ten rules' }]);

export const SCENES: readonly Scene[] = Object.freeze(PAGES.map(({ id, kind, name }) => (
    { id, name, part: kind === 'rule' ? kind : null }
)));
