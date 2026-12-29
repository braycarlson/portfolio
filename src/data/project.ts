export interface ProjectMeta {
    story?: string;
}

export const PINNED: readonly string[] = Object.freeze([
    'scylla',
    'tigerstyle-lsp',
    'celeste',
    'nimble',
]);

export const HIDDEN: readonly string[] = Object.freeze(['braycarlson', 'dotfiles', 'avgn_paper']);

export const SORT_ORDER: readonly string[] = Object.freeze([
    'scylla',
    'tigerstyle-lsp',
    'celeste',
    'nimble',
    'mute',
    'resolve',
    'swarm',
    'forgecast',
    'alphares',
    'django-kaleidoscope',
    'docket',
    'docmux',
    'confluence.rs',
    'jira.rs',
    'celeste-django',
    'celeste-zig',
    'abyss',
    'rift',
    'umbra',
    'locker',
    'dusk',
    'solopass',
    'phantom',
    'prototype',
    'kalymma',
    'mantra',
    'arc',
    'bounded-zig',
    'json-zig',
    'toml-zig',
    'yaml-zig',
    'dotenv-zig',
    'alias-zig',
    'docker-zig',
    'lacuna',
    'wca-zig',
    'vda-zig',
    'gfdi',
    'fit-zig',
    'garmin-zig',
    'undertasker',
    'senna',
    'asol',
    'slapshot',
    'swarm_extension',
    'resolve-lint-action',
    'warbler',
    'avs',
    'thesis',
    'cachecontrol',
    'portfolio',
    'dimensionality',
    'dasc',
    'hrtf',
    'viking',
    'composer',
    'pioneer',
    'bockbluster',
    'memory',
    'aoc',
    'pathofduplicates',
    'dbgen',
    'forknife',
    'console',
]);

export const PROJECT_META: Readonly<Record<string, ProjectMeta>> = Object.freeze({
    swarm: {
        story: 'A developer tool for generating project context to share with an LLM. You can '
            + 'select files from the explorer and copy the path and content of each file. You '
            + 'control what is shared, and the LLM does not need access to your environment.',
    },
    forgecast: {
        story: 'An app for tracking trending repositories across GitHub, GitLab and Codeberg. The '
            + 'GitHub mobile app had slow search and it was impossible to prioritize specific '
            + 'languages. The repositories are ranked by how quickly they gain stars and forks. '
            + 'The project also served as an opportunity to work with Elixir.',
    },
    nimble: {
        story: 'An input automation toolkit for Windows and Linux. The same low-level input logic '
            + 'was needed across multiple projects, including a peripheral locker and a '
            + 'system-wide mute tool, so it was extracted into a reusable library. It supports '
            + 'hooks, hotkeys, remapping and input synthesis. A window tiling manager is planned '
            + 'as a future addition.',
    },
    mute: {
        story: 'A tool to lock default playback and recording devices on Windows and Linux. A PS5 '
            + 'controller registers as a media device and overrides the default headset and '
            + 'microphone when connected. The tool restores the preferred devices when the default '
            + 'changes. It also provides a global mute and deafen across the entire operating '
            + 'system.',
    },
    alphares: {
        story: 'A tool to save and persist a custom resolution in Fortnite. The stretched '
            + 'resolution was a popular competitive technique, but every game update would reset '
            + 'the settings. The only workaround was navigating to %LOCALAPPDATA%, editing a '
            + 'configuration file and setting it to read-only. The tool simplifies that process.',
    },
    warbler: {
        story: 'A pipeline for segmenting, clustering and visualizing Adelaide\'s warbler songs. '
            + 'The recordings are segmented into individual notes using avs and converted from '
            + 'audio to spectrograms. Dimensionality reduction and clustering are then used to '
            + 'identify patterns across the recordings.',
    },
    locker: {
        story: 'A peripheral locker for Windows and Linux that disables the mouse and keyboard on '
            + 'demand, allowing you to clean your desk and devices without unintended input. The '
            + 'devices are locked with a shortcut or from the tray menu, and you can unlock them '
            + 'by typing a word.',
    },
    dusk: {
        story: 'A screen dimmer for Windows and Linux. A bright screen can be uncomfortable in a '
            + 'dark room, even at the lowest backlight setting. The tool dims all monitors, a '
            + 'single monitor or a region that you draw with the mouse. You can change the level '
            + 'from the tray menu or with a shortcut.',
    },
    solopass: {
        story: 'A system tray client for Twingate on Linux. Twingate is a service for remote '
            + 'access to private networks. You can connect, sign in and switch accounts from the '
            + 'tray menu, and a window lists the resources that your account can access. The tool '
            + 'runs the twingate command-line client.',
    },
    undertasker: {
        story: 'A configurable launcher for Windows. The built-in management of startup '
            + 'applications is all or nothing. An application is launched at each sign-in or not '
            + 'at all. The tool stores a list of applications and terminal commands, and launches '
            + 'all of them on demand.',
    },
    umbra: {
        story: 'A system tray application framework for Windows and Linux in Zig. The same '
            + 'boilerplate was being repeated across multiple system tray tools and widgets, so it '
            + 'was consolidated into a reusable framework. The framework provides the tray icon, '
            + 'menus, notifications and timers for an application.',
    },
    swarm_extension: {
        story: 'An extension to integrate swarm into PyCharm and Sublime Text. The extension was '
            + 'created after coworkers expressed interest in using swarm but worked exclusively in '
            + 'those editors.',
    },
    'wca-zig': {
        story: 'A library that wraps the Windows Core Audio API in Zig. The raw API requires '
            + 'working with COM interfaces, verbose boilerplate and documentation that assumes '
            + 'prior COM knowledge. The library provides device enumeration, volume control, audio '
            + 'sessions, playback and recording.',
    },
    'vda-zig': {
        story: 'A library for the Windows virtual desktop API. Windows only exposes virtual '
            + 'desktops through undocumented COM interfaces, and the interfaces change between '
            + 'builds. The library can create, switch, rename and reorder desktops, and it can '
            + 'move or pin windows.',
    },
    arc: {
        story: 'A library for structured, leveled logging in Zig, ported from uber-go/zap. The '
            + 'same logging setup was being repeated across multiple tray applications, so it was '
            + 'consolidated into a shared library. Entries are written as JSON or plain text to '
            + 'the console, a rotating file or both.',
    },
    mantra: {
        story: 'A library for audio endpoint control on Windows and Linux. The library can list '
            + 'the audio devices, change the default device and set the volume and mute state of '
            + 'each device. It was written for the mute tool, which requires the same behavior on '
            + 'both platforms.',
    },
    kalymma: {
        story: 'A screen overlay library for Windows and Linux. An application can use the library '
            + 'to draw above other windows and receive mouse and keyboard input. It was written '
            + 'for mute, which needed an on-screen widget without a full GUI toolkit.',
    },
    phantom: {
        story: 'A tray application that prevents a computer from becoming idle. Idle timers and '
            + 'presence indicators treat a lack of input as absence, even while a long build or '
            + 'transfer is running. The application moves the mouse pointer a short distance every '
            + 'ten seconds while it is active.',
    },
    prototype: {
        story: 'A Windows desktop interface for inspecting and arranging top-level windows and '
            + 'virtual workspaces. You can move windows between workspaces, and only the windows '
            + 'of the active workspace are displayed. The project is an early step toward a window '
            + 'tiling manager.',
    },
    gfdi: {
        story: 'A tool to copy FIT files from a Garmin watch over Bluetooth LE. An activity is '
            + 'normally synchronized to Garmin Connect before it can be downloaded. The tool '
            + 'implements Garmin\'s GFDI protocol and copies the files directly from the watch, '
            + 'without any Garmin software.',
    },
    'fit-zig': {
        story: 'A decoder and encoder for the FIT file format in Zig. Garmin watches and other '
            + 'fitness devices store activities in this format. The library decodes each field '
            + 'with its name, scale and units, and can write the data to a new FIT file.',
    },
    'bounded-zig': {
        story: 'A library of fixed-capacity containers for Zig. The library provides an array, a '
            + 'buffer and a map, and the capacity of each container is set at compile time. A '
            + 'container returns an error when it is full instead of allocating more memory.',
    },
    'json-zig': {
        story: 'A JSON decoder and writer for Zig, tested against JSONTestSuite and the yyjson '
            + 'suite. The library decodes JSON into Zig types and can edit a document with JSON '
            + 'Pointer, JSON Patch and Merge Patch. It can also read a JSON Lines file one record '
            + 'at a time.',
    },
    'toml-zig': {
        story: 'A TOML parser and writer for Zig, tested against toml-test. When a value is '
            + 'edited, the comments, whitespace and order of the file are preserved. This allows '
            + 'an application to update a configuration file that is also edited by hand.',
    },
    'yaml-zig': {
        story: 'A YAML parser and writer for Zig, tested against yaml-test-suite. The library can '
            + 'decode a document into Zig types, convert it to JSON and edit it without removing '
            + 'the comments.',
    },
    'dotenv-zig': {
        story: 'A .env file reader for Zig. The format has no specification, so python-dotenv is '
            + 'used as the reference. The library is tested against results that were generated '
            + 'with python-dotenv. If a line is invalid, its position is reported and the '
            + 'remaining lines are loaded.',
    },
    'alias-zig': {
        story: 'A weighted sampler for Zig, based on the alias method of Vose (1991). The library '
            + 'builds a table from a set of weights. Each sample is then drawn in constant time, '
            + 'regardless of the number of outcomes.',
    },
    'docker-zig': {
        story: 'A Docker Engine API client for Zig, generated from Docker\'s OpenAPI '
            + 'specification. The client connects to Docker over TCP, a Unix socket or a named '
            + 'pipe, and supports streaming responses such as container logs. It is tested against '
            + 'a running Docker daemon.',
    },
    lacuna: {
        story: 'A library for writing Python extension modules in Zig. Functions, classes and '
            + 'enums are declared in Zig, and the conversions to and from Python are generated at '
            + 'compile time. One wheel supports Python 3.11 and later. The library is similar to '
            + 'PyO3 and maturin for Rust.',
    },
    'garmin-zig': {
        story: 'A client for the Garmin Connect API in Zig. Garmin does not offer a public API for '
            + 'personal data. The client signs in through the Garmin website and provides access '
            + 'to activities, health data and training metrics. It can also download the original '
            + 'FIT files.',
    },
    resolve: {
        story: 'A Django template compiler written in Rust. Django resolves {% extends %} and {% '
            + 'include %} tags each time a page is rendered. The compiler resolves them ahead of '
            + 'time and writes each page as a single template. It can also check the templates for '
            + 'broken or missing paths.',
    },
    'django-kaleidoscope': {
        story: 'A debugging toolbar for Django. The toolbar displays the SQL queries, templates, '
            + 'cache calls and signals for each page during development. Repeated queries are '
            + 'grouped to help you find N+1 queries. It also includes panels for profiling the '
            + 'time and memory usage of a view.',
    },
    'resolve-lint-action': {
        story: 'A GitHub action that runs the template linter from resolve. A broken {% extends %} '
            + 'or {% include %} path normally causes an error only when the view is rendered. The '
            + 'action reports these paths in CI. It also installs the dependencies of the project '
            + 'to check templates from third-party apps.',
    },
    docket: {
        story: 'An issue tracker for one person and their AI agents. You manage the issues on a '
            + 'board in the browser, and the agents create and update them through an MCP server. '
            + 'The tracker runs locally and records who made each change.',
    },
    'tigerstyle-lsp': {
        story: 'A linter for TigerBeetle\'s TigerStyle and NASA\'s Power of Ten. The linter '
            + 'supports Go, JavaScript, Odin, Python, Rust, TypeScript and Zig. The rules detect '
            + 'problems such as recursion, loops without an upper bound and functions without '
            + 'assertions. It runs from the command line and in VS Code, IntelliJ and Sublime '
            + 'Text.',
    },
    celeste: {
        story: 'A hypervisor for deterministic simulation testing, built on KVM. The hypervisor '
            + 'runs a program in a virtual machine and injects faults such as disk errors, network '
            + 'partitions and power loss. It then verifies that no acknowledged write was lost. '
            + 'Each run is controlled by a seed, and a failure can be reproduced with the same '
            + 'seed.',
    },
    'celeste-django': {
        story: 'A tool for testing a Django project with celeste. The project runs in a virtual '
            + 'machine with gunicorn and PostgreSQL. You define the actions of a test and the '
            + 'conditions that must be true afterwards. Processes and connections are interrupted '
            + 'during the test, and the conditions are verified after a simulated power failure.',
    },
    'celeste-zig': {
        story: 'A library for testing a Zig program with celeste. A simulation is a Zig file that '
            + 'defines the actions of the program and the conditions that must be true afterwards. '
            + 'Faults are injected while the actions run, and the conditions are verified after a '
            + 'simulated power failure.',
    },
    scylla: {
        story: 'A parser and formatter for Zig, Rust, Go, Odin, Python, JavaScript, TypeScript, '
            + 'CSS, HTML and Django templates. All memory is allocated at startup, before a file '
            + 'is parsed. The formatters are tested against reference tools such as ruff, rustfmt '
            + 'and gofmt. tigerstyle-lsp uses scylla to analyze source code.',
    },
    docmux: {
        story: 'A converter between Markdown, DOCX and Atlassian Document Format, written in Rust. '
            + 'Confluence and Jira store text in Atlassian Document Format. The library has no '
            + 'dependencies and does not allocate memory on the heap. It returns an error if a '
            + 'document exceeds a fixed limit.',
    },
    'confluence.rs': {
        story: 'A Confluence Cloud REST API client for Rust, generated from Atlassian\'s OpenAPI '
            + 'specifications. The client supports the v1, v2 and Automation APIs. The v1 API is '
            + 'included because v2 does not support some features, such as CQL search and '
            + 'attachment uploads.',
    },
    'jira.rs': {
        story: 'A Jira Cloud REST API client for Rust, generated from Atlassian\'s OpenAPI '
            + 'specifications. The client supports the APIs for the Jira platform, Jira Software, '
            + 'Jira Service Management, Assets and Automation.',
    },
    senna: {
        story: 'A companion app for League of Legends, intended for players who are new to the '
            + 'game. The app connects to the LCU, listens for game events and selects runes, items '
            + 'and summoner spells during champion select. It also displays statistics and builds '
            + 'for each champion.',
    },
    rift: {
        story: 'An asynchronous client for the Riot Games API in Rust. The API is large, and its '
            + 'endpoints are divided by region and rate limited. The endpoints and models are '
            + 'generated from a community-maintained OpenAPI specification. The client also '
            + 'provides rate limiting, retries and caching.',
    },
    abyss: {
        story: 'A collection and analytics service for League of Legends data. The service uses '
            + 'rift to collect matches from the Riot Games API, starting with the highest-ranked '
            + 'players. The data is stored in PostgreSQL. The statistics for champions, builds and '
            + 'matchups are available through an HTTP API.',
    },
    cachecontrol: {
        story: 'A browser extension for Firefox, Chrome and Edge that disables the cache for '
            + 'specific websites. The extension was built to address aggressive caching behavior '
            + 'that makes development and testing difficult. Each rule can be limited to specific '
            + 'resource types, such as scripts, stylesheets or images.',
    },
    viking: {
        story: 'A Discord bot that served as an introduction to Python. The project made learning '
            + 'fun and interactive, and remains one of the approaches recommended to new '
            + 'developers for learning to program.',
    },
    composer: {
        story: 'A music player built in C++ and Qt for CPSC 3770: Human-Computer Interaction. The '
            + 'project provided a foundation in audio programming.',
    },
    pioneer: {
        story: 'A graphics editor for applying filters, adjusting curves and manipulating images '
            + 'interactively. The tool was used to explore image processing techniques when '
            + 'working on CPSC 4995: Deep Learning and Digit Recognition.',
    },
    avs: {
        story: 'A tool for segmenting animal vocalizations from field recordings. The GUI allows '
            + 'researchers to configure the segmentation parameters visually, without writing '
            + 'code. An incorrect segment can be excluded by clicking on it.',
    },
    thesis: {
        story: 'An undergraduate thesis on deep learning approaches to object detection of '
            + 'occluded objects. The project was the capstone of the degree and required managing '
            + 'a long-term research effort from literature review through implementation to '
            + 'defense.',
    },
    aoc: {
        story: 'A collection of Advent of Code solutions. The event is an opportunity to '
            + 'experiment with approaches that would not be used in production and to remember '
            + 'that programming is supposed to be fun.',
    },
    dasc: {
        story: 'A collection of introductory projects from DASC 4850: Introduction to Data Science '
            + 'and Analytics in Python I and II. The projects cover the fundamentals, including '
            + 'linear and logistic regression, classification and natural language processing.',
    },
    dimensionality: {
        story: 'An exploration into dimensionality reduction using PCA, ICA, t-SNE and UMAP for '
            + 'NEUR 4700: Advanced Applications of Computational Methods. The project also '
            + 'included a presentation on PCA using the Manim package created by 3Blue1Brown.',
    },
    bockbluster: {
        story: 'A fictional video game rental service built for CPSC 3660: Introduction to '
            + 'Databases using HTML, CSS, jQuery, PHP and MySQL. The application includes '
            + 'authentication, form validation, CRUD operations for several entities, live '
            + 'searching and more.',
    },
    hrtf: {
        story: 'A demonstration of the Head-related Transfer Function and audio convolution. You '
            + 'can select a point from a scatter plot, and it is matched to the closest impulse '
            + 'response by azimuth and elevation. The audio is then convolved with the impulse '
            + 'response to simulate directional sound.',
    },
    memory: {
        story: 'A memory match game created in MATLAB for NEUR 3690: Programming and Statistics. '
            + 'The game supports text or image matching depending on the difficulty, and includes '
            + 'cheat codes to advance the level or stage.',
    },
    slapshot: {
        story: 'A synchronous and asynchronous client for the unofficial NHL API. The API is '
            + 'undocumented and divided across several services, each with its own paths, '
            + 'parameters and response formats. The client provides one typed interface for all of '
            + 'them. The project began as aionhl, which was only asynchronous.',
    },
    asol: {
        story: 'A library to interact with the League of Legends LCU API. The LCU API is a local '
            + 'API that the League of Legends client provides while it is running. The library '
            + 'finds the client, sends requests and receives events through a websocket.',
    },
    dbgen: {
        story: 'A toolkit for creating .fasta files for assigning taxonomy with dada2. The project '
            + 'was built to assist with an independent study.',
    },
    pathofduplicates: {
        story: 'A tool to check for duplicate items across stash tabs in Path of Exile. The tool '
            + 'supports the Standard, Hardcore and active leagues.',
    },
    forknife: {
        story: 'The predecessor to alphares, written in C. The project was a first attempt at '
            + 'modifying Fortnite\'s settings programmatically. The concept was later rebuilt in '
            + 'C++.',
    },
    portfolio: {
        story: 'A personal website for projects, experience and publications. The website is built '
            + 'with Vue and loads the list of projects from the GitHub API. It also includes three '
            + 'illustrated stories about The Power of Ten, TigerStyle and software testing.',
    },
    console: {
        story: 'A command-line interface tool for managing undertasker. The tool allows you to add '
            + 'files or executables to undertasker from the terminal.',
    },
});
