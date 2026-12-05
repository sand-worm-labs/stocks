// A function's name has to say what it does: it starts with a verb (getStrategy, sendReply), asks a question (isReady, hasMode), or is a
// conversion, a derivation or an event (toPortfolio, withRule, onClose). `filled`, `told` and `words` say neither.
// A tool can only check the shape of a name. Whether it is the right name is for whoever reviews the code.

// A word missing here is added here, never silenced where it is used
const VERBS = new Set(
  `
  abort accept add allow analyze answer append apply approve ask assemble assert attach authorize
  await begin bind boot bootstrap bucket build bump cache calculate call can cancel cap capture
  catch change check choose claim classify clean clear click clip close collect commit compare
  complete compose compute configure confirm connect consume contains convert copy count cover
  create cut dated debounce decide decode decrement dedupe default define delete deploy derive
  describe design detect diff disable disconnect dismiss dispatch display do download draft drag
  draw drop dump duplicate edit emit empty enable encode end ensure enter escape estimate evaluate
  exchange execute exists exit expand expect explain export extend extract fail fetch fill filter
  finalize find finish fire fit fix flag flatten flush focus fold follow forget fork format forward
  freeze fund gate gather generate get give go grant group guard handle has hash have hide highlight
  hold humanize identify ignore import include increment index infer init initialize inject insert
  inspect install interrupt invalidate invest invite invoke is issue join judge jump keep key label
  launch lay layout leave lend limit link list listen load locate lock log login logout look lookup
  make map mark match matches maybe measure memoize merge migrate mint mirror mock mount move name
  narrow navigate need needs nest next normalize note notify nudge number observe offer on open
  order overlap override own pack pad page paint pair parse partition pass paste patch pause pay
  perform persist pick pin ping place plan play plot poll pop populate position post preload prepare
  prepend present preview price print process produce program prompt propose protect prove provide
  prune publish pull purge push put quote raise rank rate reach react read rebalance rebuild receive
  recompute record recover redirect redo reduce refetch refine reflect refresh refuse register
  reject release reload remember remove rename render renew reorder repair repeat replace reply
  report request require reset reshape resize resolve respell respond restart restore resume retry
  return reveal revert review revise revoke rewrite roll rotate round route run sanitize save say
  scale scan schedule score scroll seal search seed seek select sell send serialize serve set settle
  setup shape share shift ship shorten should show shuffle sign simplify simulate skip sleep slice
  slugify snap solve sort spawn spell spend split spread stamp stand start stash stay step stir stop
  store stream strip structure stub submit subscribe suggest sum summarize supersede supply support
  suppress suspend swap switch sync tag take tally tap tear tell test throttle throw tick tidy toast
  toggle tokenize track trade transfer transform translate trap treat trigger trim truncate try tune
  turn type unbind unblock uncover undo unescape uninstall unlink unload unlock unmount unpack unpin
  unpublish unregister unseal unset unshare unsubscribe unwatch unwrap update upgrade upload upsert
  use validate value verify view visit wait walk warm warn watch widen will window withdraw wrap
  write yield zip
  `
    .trim()
    .split(/\s+/)
);

const PREFIX = /^(to|as|from|with|without|on|use)([A-Z]|$)/;

// Names a framework or a protocol gives, which are not ours to choose
const REQUIRED = new Set([
  "canActivate", "catch", "constructor", "main", "middleware", "next", "onApplicationBootstrap", "onApplicationShutdown",
  "onModuleDestroy", "onModuleInit", "proxy", "register", "transform", "up", "down",
]);

export function isClearName(name) {
  // Components, classes and constants have their own conventions
  if (!/^[a-z]/.test(name)) return true;
  if (REQUIRED.has(name) || PREFIX.test(name)) return true;
  const firstWord = name.match(/^[a-z]+/)[0];
  return VERBS.has(firstWord);
}

const isFunction = node =>
  node?.type === "ArrowFunctionExpression" || node?.type === "FunctionExpression";

const functionNames = {
  meta: {
    type: "suggestion",
    schema: [],
    messages: { unclear: "'{{name}}' doesn't say what it does: start it with a verb, or is/has/can for a question." },
  },
  create(context) {
    const check = id => {
      if (!id || id.type !== "Identifier" || isClearName(id.name)) return;
      context.report({ node: id, messageId: "unclear", data: { name: id.name } });
    };
    return {
      FunctionDeclaration: node => check(node.id),
      VariableDeclarator: node => {
        if (isFunction(node.init)) check(node.id);
      },
      // A getter is read like a value, so it is named like one
      MethodDefinition: node => {
        if (node.kind === "method") check(node.key);
      },
    };
  },
};

export default { rules: { "function-names": functionNames } };
