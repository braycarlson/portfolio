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
        + 'safety-critical C code. They’re few enough to remember and specific enough for a tool '
        + 'to check.',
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
    lead: 'Rule 1: keep control flow simple, with no `goto`, no `setjmp` or `longjmp`, and no '
        + 'direct or indirect recursion.',
    links: [],
    name: 'Control flow',
    steps: [
        {
            name: 'Sequence',
            picture: 'Stepping stones run in a straight row to a glowing glass bowl. '
                + 'A white ball hops along them, one after the other.',
            sentence: 'The ball is the flow of control, and the stones are statements. '
                + 'You always know which one is next.',
        },
        {
            name: 'Jumps',
            picture: 'The same stones are scattered over the water. '
                + 'The ball leaps back and forth between them in long arcs.',
            sentence: 'With `goto` and `longjmp`, the next statement can be almost anywhere, '
                + 'so you have to trace every jump.',
        },
        {
            name: 'Undefined',
            picture: 'The ball leaps to a spot without a stone and falls into the water.',
            sentence: 'If `longjmp` jumps back into a function that has already returned, '
                + 'the behavior is undefined.',
        },
        {
            name: 'No recursion',
            picture: 'The stones are back in a straight row, and the ball reaches the glass.',
            sentence: 'Without recursion, the call graph is acyclic, which helps an analyzer prove '
                + 'that execution is bounded.',
        },
    ],
});

const LOOP_BOUNDS: Page = Object.freeze({
    id: 'loop-bounds',
    kind: 'rule',
    lead: 'Rule 2: give every loop a fixed upper bound. If a tool can’t prove the bound '
        + 'statically, the loop breaks the rule.',
    links: [],
    name: 'Loop bounds',
    steps: [
        {
            name: 'No bound',
            picture: 'Stones form a ring around a glowing glass bowl. '
                + 'A white ball hops round and round and never gets closer.',
            sentence: 'This loop has no bound and never exits. '
                + 'Only something like a process scheduler is meant to do that.',
        },
        {
            name: 'A bound',
            picture: 'The ring has turned into a spiral that ends at the glass. '
                + 'Each stone sinks once the ball has used it, and then the ball drops in.',
            sentence: 'Any other loop needs an explicit bound, even one that walks a linked list. '
                + 'If it’s exceeded, return an error.',
        },
        {
            name: 'A proof',
            picture: 'All the stones of the spiral come back up, one after another, '
                + 'and the ball sets off again.',
            sentence: 'You can count the stones before the ball sets off. '
                + 'A static analyzer has to do the same with the iterations.',
        },
    ],
});

const DYNAMIC_MEMORY: Page = Object.freeze({
    id: 'dynamic-memory',
    kind: 'rule',
    lead: 'Rule 3: don’t allocate memory dynamically after initialization. Allocators are '
        + 'unpredictable, and it’s easy to leak memory or to use it after it’s freed.',
    links: [],
    name: 'Dynamic memory',
    steps: [
        {
            name: 'On demand',
            picture: 'White balls hop onto a wooden raft, one after another. '
                + 'It sits lower in the water with each one.',
            sentence: 'Each ball is a call to `malloc`. They all succeed, '
                + 'and nothing in the code limits how many there are.',
        },
        {
            name: 'Out of memory',
            picture: 'One more ball lands, and the raft goes under with all of them.',
            sentence: 'The next one asks for more memory than there is, '
                + 'and the whole program goes down.',
        },
        {
            name: 'A pool',
            picture: 'A raft with six round seats holds six balls. A seventh waits on a stone '
                + 'until one of them hops off to the glass.',
            sentence: 'This program allocates six slots at startup and nothing after that. '
                + 'When they’re full, the next ball waits.',
        },
        {
            name: 'Reuse',
            picture: 'Six balls sit in the six seats. One hops off to the glass, '
                + 'and the next one takes its place.',
            sentence: 'It reuses the slots, so its memory use is fixed. '
                + 'Without recursion, the stack has a provable bound too.',
        },
    ],
});

const FUNCTION_LENGTH: Page = Object.freeze({
    id: 'function-length',
    kind: 'rule',
    lead: 'Rule 4: keep every function short enough to print on one sheet of paper. '
        + 'With one statement per line, that’s about 60 lines.',
    links: [],
    name: 'Function length',
    steps: [
        {
            name: 'Screens',
            picture: 'A long row of stones runs away into the dark. One of them is missing.',
            sentence: 'This function runs on for several screens, '
                + 'and one of its statements is missing.',
        },
        {
            name: 'The defect',
            picture: 'A white ball hops along the row, reaches the gap, and falls into the water.',
            sentence: 'You never see all of it at once, '
                + 'so you find the defect when the code reaches it.',
        },
        {
            name: 'One page',
            picture: 'The same stones lie in short rows, like lines on a page. '
                + 'The empty place is easy to see, and a new stone fills it.',
            sentence: 'On one page, the whole function is in view, and the gap is easy to spot.',
        },
        {
            name: 'One unit',
            picture: 'The ball follows the short rows to the glass.',
            sentence: 'At this length, a function can be one logical unit '
                + 'that you understand and verify on its own.',
        },
    ],
});

const ASSERTIONS: Page = Object.freeze({
    id: 'assertions',
    kind: 'rule',
    lead: 'Rule 5: average at least two assertions per function. They check for conditions that '
        + 'should never occur, and they have no side effects.',
    links: [],
    name: 'Assertions',
    steps: [
        {
            name: 'Check',
            picture: 'A tall stone wall with a round hole stands in dark water. '
                + 'Behind it, ten stepping stones lead to a glowing glass bowl.',
            sentence: 'This assertion checks a precondition: '
                + 'the code behind it only works with a ball.',
        },
        {
            name: 'Holds',
            picture: 'A white ball leaps through the round hole, crosses the ten stones, and lands '
                + 'in the glass bowl, which glows brighter.',
            sentence: 'The condition holds, and execution continues.',
        },
        {
            name: 'Fails',
            picture: 'A white cube has slammed into the wall around the round hole. It is cracked '
                + 'and jammed there, and the corners that do not fit are falling off.',
            sentence: 'A cube fails the test, so the function returns an error to its caller.',
        },
        {
            name: 'Missing',
            picture: 'The wall is gone. The cube has crossed the ten stones and smashed the glass '
                + 'bowl, and its light has gone out.',
            sentence: 'Without the assertion, the cube goes through, '
                + 'and the failure shows up ten statements later.',
        },
        {
            name: 'Density',
            picture: 'Two stone walls, each with the same round hole, stand along the ten stones '
                + 'that lead to the glowing glass bowl.',
            sentence: 'The more assertions there are, the better the odds of catching a defect, '
                + 'but `assert(true)` doesn’t count.',
        },
    ],
});

const SCOPE: Page = Object.freeze({
    id: 'scope',
    kind: 'rule',
    lead: 'Rule 6: declare data objects in the smallest scope you can. '
        + 'Code can’t reference or corrupt what isn’t in scope.',
    links: [],
    name: 'Scope',
    steps: [
        {
            name: 'Global',
            picture: 'A white ball rests on a stone in the middle of a path. '
                + 'Other balls leap over it as they pass.',
            sentence: 'The ball that stays put is a global variable, '
                + 'and any function that passes can change it.',
        },
        {
            name: 'Corrupted',
            picture: 'A passing ball clips it and knocks it into the water.',
            sentence: 'One of them corrupts it. To find out which, you have to check every '
                + 'statement that assigns to it.',
        },
        {
            name: 'Local',
            picture: 'The ball sits behind four low walls, away from the path. '
                + 'The other balls go by without touching it.',
            sentence: 'Now it’s local to the one function that needs it, '
                + 'and nothing else can reference it.',
        },
        {
            name: 'Diagnosis',
            picture: 'One wall of the room goes down. The ball hops out, follows the path, '
                + 'and lands in the glass.',
            sentence: 'If its value is ever wrong, only a few statements could have set it.',
        },
    ],
});

const RETURN_VALUES: Page = Object.freeze({
    id: 'return-values',
    kind: 'rule',
    lead: 'Rule 7: check the return value of every non-void function, and check the parameters '
        + 'inside every function. This may be the rule people break most often.',
    links: [],
    name: 'Return values',
    steps: [
        {
            name: 'A call',
            picture: 'One stone in the row rises out of the water and sinks again. '
                + 'A white ball crosses while it is up.',
            sentence: 'This stone is a call that can fail. Most of the time, it works.',
        },
        {
            name: 'Unchecked',
            picture: 'A ball jumps while the stone is under water and falls in.',
            sentence: 'This caller ignores the return value, '
                + 'so it carries on after the call has failed.',
        },
        {
            name: 'Checked',
            picture: 'A ball waits at the edge until the stone is back, then crosses to the glass.',
            sentence: 'This one checks the return value, '
                + 'and only goes on when the call has succeeded.',
        },
        {
            name: 'Ignored',
            picture: 'The ball sits in the glowing glass at the end of the row.',
            sentence: 'To ignore a result on purpose, as with `printf`, cast it to `(void)`, '
                + 'so readers know it isn’t a mistake.',
        },
    ],
});

const PREPROCESSOR: Page = Object.freeze({
    id: 'preprocessor',
    kind: 'rule',
    lead: 'Rule 8: use the preprocessor only for header files and simple macros. '
        + 'Don’t use token pasting, variable argument lists, or recursive macro calls.',
    links: [],
    name: 'Preprocessor',
    steps: [
        {
            name: 'Source',
            picture: 'A long stone screen hides the middle of the path. '
                + 'A white ball hops behind it.',
            sentence: 'The screen is the preprocessor. '
                + 'It rewrites your code before the compiler sees it.',
        },
        {
            name: 'Expansion',
            picture: 'A cube comes out from behind the screen and smashes the glass bowl.',
            sentence: 'What comes out can be something else, '
                + 'and it’s hard to tell from the source, even for a tool.',
        },
        {
            name: 'No macro',
            picture: 'The screen is gone. The ball hops the whole way in plain sight '
                + 'and lands in the glass.',
            sentence: 'Without the macro, the code you read is the code that gets compiled.',
        },
        {
            name: 'Conditional',
            picture: 'The ball sits in the glowing glass at the end of the open path.',
            sentence: 'Limit conditional compilation too: ten directives can mean up to '
                + '1,024 versions of the code to test.',
        },
    ],
});

const POINTERS: Page = Object.freeze({
    id: 'pointers',
    kind: 'rule',
    lead: 'Rule 9: use at most one level of dereferencing, and don’t hide it in a macro or a '
        + '`typedef`. Don’t use function pointers.',
    links: [],
    name: 'Pointers',
    steps: [
        {
            name: 'One level',
            picture: 'Light from the glass bowl comes through a small hole in a wall, '
                + 'hits a round mirror, and lands on a white ball.',
            sentence: 'The mirror is a pointer, and the light is the value it points to. '
                + 'This is one level of dereferencing.',
        },
        {
            name: 'Four levels',
            picture: 'The beam goes back and forth between four mirrors '
                + 'before it reaches the ball.',
            sentence: 'With four levels, you and the analyzer have to follow every one of them '
                + 'to find the data.',
        },
        {
            name: 'Changed',
            picture: 'A ball bumps one mirror, which turns a little. The beam misses the '
                + 'next mirror, and the white ball is dark.',
            sentence: 'When one pointer in the chain changes, '
                + 'the last dereference reads the wrong data.',
        },
        {
            name: 'Functions',
            picture: 'One mirror sends the beam to the ball again.',
            sentence: 'Function pointers are out too: with them, a tool may not be able to prove '
                + 'that there’s no recursion.',
        },
    ],
});

const WARNINGS: Page = Object.freeze({
    id: 'warnings',
    kind: 'rule',
    lead: 'Rule 10: from the first day, compile with all warnings on at the most pedantic setting, '
        + 'and run a static analyzer daily. Both should report zero warnings.',
    links: [],
    name: 'Warnings',
    steps: [
        {
            name: 'Warning',
            picture: 'A thin crack runs across one of the stones. A white ball still gets across.',
            sentence: 'The compiler gives a warning about this statement. '
                + 'The code still works, so nobody looks into it.',
        },
        {
            name: 'Dismissed',
            picture: 'More balls cross. The crack gets longer and wider with each landing.',
            sentence: 'Everyone assumes that the warning is invalid, '
                + 'and the defect stays in the code.',
        },
        {
            name: 'Failure',
            picture: 'The stone breaks in two under a ball, and the ball slides into the '
                + 'water.',
            sentence: 'Much later the code fails, and it turns out that the warning was valid.',
        },
        {
            name: 'Zero',
            picture: 'A new stone is in place, and the ball crosses to the glass.',
            sentence: 'Fix every warning. If one really is wrong, rewrite the code '
                + 'until the tool no longer gets confused.',
        },
    ],
});

const CLOSING: Page = Object.freeze({
    id: 'all-ten',
    kind: 'closing',
    lead: 'The rules make it easier to prove that code terminates and stays within its memory. '
        + 'Holzmann compares them to a seat belt: a little uncomfortable at first, '
        + 'then second nature.',
    links: [
        { href: 'https://spinroot.com/gerard/pdf/P10.pdf', label: 'The original paper' },
        { href: '/', label: 'Brayden Carlson' },
    ],
    name: 'All ten',
    steps: [
        {
            name: 'The path',
            picture: 'A white ball crosses all ten stones, and each one stays lit behind it. '
                + 'It lands in the glass bowl, which glows brighter.',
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
