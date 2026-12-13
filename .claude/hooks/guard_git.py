"""Claude Code hook: keep Claude sessions from changing ``main`` and from merging.

Why: In the free GitHub plan ``main`` cannot be protected in a private repository, and the
proxy of Claude cloud sessions allows pushes to ``main``. Until the launch (public repo with
branch protection) this hook keeps Claude sessions from changing ``main``. Only humans merge.
See docs/entscheidungen/0006-freigabe-ohne-github-team.md and
docs/entscheidungen/0011-schutz-von-main.md (rules and limits).

Claude Code calls this script before every tool call that runs a command line (Bash,
PowerShell, Monitor) and before every MCP tool (``.claude/settings.json``). Blocked are

* every ``git push`` whose target is ``main``: written out (``main``, ``HEAD:main``,
  ``refs/heads/main``, ``:main``, ``--delete main``), implied (``--all``, ``--mirror`` and
  their abbreviations, a push without target or with ``HEAD`` while ``main`` is checked out,
  ``push.default`` ``matching`` or ``upstream``, a push refspec or mirror remote in the git
  configuration) or not readable from the command line (variables, command substitution,
  globs, computed arguments, a current branch that cannot be determined);
* ``git push --no-verify``, inline or written git configuration that can change what git
  does (aliases, push targets, hooks, editors and other commands), git environment
  variables set on the same line, git aliases that lead to a blocked command, and pushes
  that bypass ``git push`` (``send-pack``, ``http-push``, ``remote-*``, ``subtree push``);
* ``git merge`` while ``main`` is checked out (except ``--ff-only`` from ``origin/main``);
* ``gh pr merge``, ``gh api`` calls that merge, move or delete branches, write files or
  change protection or repository settings, the GraphQL mutations that merge, enable
  auto-merge, move branches or write commits, ``gh repo edit --default-branch`` or
  ``--enable-auto-merge``, and gh aliases that lead there;
* writing requests to GitHub with other HTTP clients (curl, wget, Invoke-WebRequest,
  Invoke-RestMethod, HTTPie, xh), and writing requests whose address is a variable;
* shell commands that write to the guard itself (``.claude/hooks/``,
  ``.claude/settings*.json``) or to ``.git/config`` and ``.git/hooks/``;
* MCP tools that merge or enable auto-merge, that write to ``main`` (or to the default
  branch), change repository settings or workflow files, and MCP tools whose command or
  code would be blocked here.

The script reads heredocs and PowerShell here-strings (text, unless a shell or interpreter
reads them), skips comments, and looks inside nested shells (``bash -c``, ``powershell
-Command``, ``cmd /c``, ``eval``, ``Invoke-Expression``, ``-EncodedCommand``), wrappers
(``sudo``, ``env``, ``timeout``, ``xargs``, ``uv run``, ``Start-Process`` …), line
continuations, the escape characters of PowerShell and cmd, scripts that are run and
inline code of interpreters.

When in doubt it blocks ("lieber zu streng als zu locker"). It is a guard rail against
mistakes, not a security barrier: it reads the command line, not what a program does at run
time. The git hook ``.claude/hooks/pre-push`` catches pushes to main from any source on the
machines where it is installed.

Input (stdin): the PreToolUse JSON of Claude Code (``tool_name``, ``tool_input``, ``cwd``).
Output: exit code 0 = allowed; exit code 2 = blocked, reason on stderr (shown to Claude).
Tested in tests/test_guard_hook.py. Standard library only, Python 3.8 or newer.
"""

from __future__ import annotations

import base64
import binascii
import json
import os
import re
import shlex
import subprocess
import sys
import threading
import time
from typing import Callable, Dict, Iterator, List, NamedTuple, Optional, Set, Tuple

PROTECTED_BRANCH = "main"
MAX_DEPTH = 6
MAX_CHECKS = 3000
MAX_SECONDS = 8.0
MAX_SCRIPT_BYTES = 1_000_000
UNKNOWN = "\0unbekannt"
"""Simulated branch that cannot be determined (``git rebase … X``, nested shells)."""

BranchLookup = Callable[[str], Optional[str]]
Config = Dict[str, List[str]]
ConfigLookup = Callable[[str], Config]
AliasLookup = Callable[[], Dict[str, str]]

PUNCTUATION = set(";&|()\n<>")

PREFIX_WORDS = {
    "sudo", "doas", "env", "command", "builtin", "nohup", "time", "exec", "noglob",
    "if", "then", "else", "elif", "do", "while", "until", "!", "try", "catch", "finally",
}  # fmt: skip
EXEC_PREFIXES = {
    "run", "exec", "xargs", "timeout", "nice", "nohup", "sudo", "doas", "env", "time",
    "stdbuf", "ionice", "watch", "then", "do", "else", "start", "npx", "dlx", "-exec",
}  # fmt: skip
"""Words after which the next word is a program that runs (``uv run python x.py``)."""
CD_COMMANDS = {"cd", "chdir", "set-location", "sl"}
PUSHD = {"pushd", "push-location"}
POPD = {"popd", "pop-location"}
SHELLS = {"bash", "sh", "zsh", "dash", "ksh", "mksh", "ash", "fish", "busybox", "tcsh", "csh"}
POWERSHELLS = {"pwsh", "powershell", "powershell_ise"}
OTHER_SHELLS = {"cmd", "wsl", "wslhost"}
INTERPRETER_RE = re.compile(
    r"^(python[0-9.]*|pythonw|py|pypy[0-9.]*|node|nodejs|deno|bun|ruby|irb|perl|php|lua"
    r"|luajit|rscript|tclsh|wish|osascript|cscript|wscript|groovy|jshell|julia|elixir|swift)$"
)
EVAL_COMMANDS = {"eval", "iex", "invoke-expression"}
SOURCE_COMMANDS = {"source", "."}
SCRIPT_RUNNERS = {"uv", "uvx", "pipx", "poetry", "pdm", "hatch", "rye", "conda", "pixi"}
PS_START = {
    "start-process", "saps", "start", "start-job", "sajb", "start-threadjob",
    "invoke-command", "icm",
}  # fmt: skip
PS_START_PARAMETERS = re.compile(
    r"^-(filepath|argumentlist|args|nonewwindow|wait|passthru|workingdirectory|windowstyle|verb"
    r"|redirectstandard\w*|credential|loaduserprofile|usenewenvironment|environment|scriptblock"
    r"|computername|name|session|asjob|noprofile|file|command|initializationscript|inputobject"
    r"|runas32|psversion|nonewscope)(:.*)?$",
    re.IGNORECASE,
)
XARGS = {"xargs", "parallel"}
HTTP_CLIENTS = {
    "curl", "wget", "wget2", "http", "https", "xh", "xhs", "httpie",
    "invoke-webrequest", "iwr", "invoke-restmethod", "irm", "aria2c",
}  # fmt: skip
LOOKUP_COMMANDS = {"which", "where", "type", "get-command", "gcm", "whereis", "command"}
DATA_PROGRAMS = {
    "echo", "printf", "write-output", "write", "write-host", "write-information",
    "write-verbose", "write-warning", "write-error", "write-debug", "out-host", "out-file",
    "set-content", "sc", "add-content", "ac", "tee", "tee-object", "grep", "egrep", "fgrep",
    "rg", "ag", "ack", "findstr", "select-string", "sls", "true", ":", "rem", "cat", "type",
    "get-content", "gc", "less", "more", "head", "tail", "wc", "sort", "uniq", "cut", "jq",
}  # fmt: skip
"""Programs whose arguments are only text or file names: never searched for commands."""
WRITERS = {
    "tee", "tee-object", "out-file", "set-content", "sc", "add-content", "ac", "cp", "copy",
    "copy-item", "mv", "move", "move-item", "rm", "del", "remove-item", "ri", "truncate",
    "new-item", "ni", "rename-item", "ren",
}  # fmt: skip
PROTECTED_PATHS = re.compile(
    r"(^|[/=:\s'\"])(\.claude/(hooks(/|$|[\s'\"])|settings(\.local)?\.json\b)|\.git/(config\b|hooks(/|$|[\s'\"])))"
    r"|(^|[/=:\s'\"])\.(claude|git)/?($|[\s'\"])",
    re.IGNORECASE,
)
"""The guard itself: ``.claude/hooks/``, ``.claude/settings*.json``, ``.git/hooks/``,
``.git/config`` and the folders ``.claude`` and ``.git`` as a whole (decision 0011).
Only humans change them."""
READ_ONLY_PROGRAMS = {
    "cat", "type", "get-content", "gc", "head", "tail", "less", "more", "grep", "egrep",
    "fgrep", "rg", "findstr", "select-string", "sls", "wc", "diff", "cmp", "fc", "sha256sum",
    "shasum", "md5sum", "file", "stat", "ls", "dir", "get-childitem", "gci", "tree", "test",
    "[", "echo", "printf", "write-host", "write-output", "cd", "chdir", "set-location", "sl",
    "pushd", "push-location", "get-item", "gi", "get-filehash", "resolve-path", "realpath",
    "readlink", "jq", "code", "notepad",
}  # fmt: skip
"""Programs that only read a file (or open it for a human) when they name a protected path."""
READ_ONLY_GIT = {
    "status", "diff", "log", "show", "blame", "ls-files", "ls-tree", "grep", "add", "commit",
    "cat-file", "rev-parse", "check-ignore", "difftool", "shortlog", "whatchanged",
}  # fmt: skip
MAX_COMMAND_LENGTH = 100_000
"""Longer command lines are blocked unread: reading them could take longer than the hook may."""
WATCHDOG_SECONDS = 20.0
"""The hook gives up (and blocks) before Claude Code's timeout of 30 seconds."""


def is_protected_path(word: str) -> bool:
    """True if a word names the guard itself or could match it as a glob (``.cl*``)."""
    text = word.replace("\\", "/")
    if PROTECTED_PATHS.search(text):
        return True
    if re.search(r"[$`]", text) and re.search(
        r"hook|pre-push|\.claude|\.git\b|setting", text, re.I
    ):
        return True  # $(git rev-parse --git-path hooks)/pre-push: computed, but aimed at the guard
    if not re.search(r"[*?\[]", text):
        return False
    if re.search(r"hook|setting", text, re.IGNORECASE):
        return True
    for segment in text.split("/"):  # .c*, .gi?, .[c]laude could match .claude or .git
        prefix = re.split(r"[*?\[]", segment)[0].lower()
        if prefix.startswith(".") and (".claude".startswith(prefix) or ".git".startswith(prefix)):
            return True
    return False


GIT_DATA_FLAGS = {"-m", "--message", "--grep", "--author", "--committer", "-S", "-G"}
GH_DATA_FLAGS = {
    "--title", "-t", "--body", "-b", "--notes", "-n", "--description", "-d", "--desc",
    "--subject", "--message", "-m", "--search", "-S", "--jq", "-q", "--template",
}  # fmt: skip
GH_COMMANDS = {
    "accessibility", "agent-task", "alias", "api", "attestation", "auth", "browse", "cache",
    "co", "codespace", "completion", "config", "copilot", "extension", "ext", "gist",
    "gpg-key", "help", "issue", "label", "org", "pr", "preview", "project", "release", "repo",
    "ruleset", "run", "search", "secret", "ssh-key", "status", "variable", "version",
    "workflow",
}  # fmt: skip
GIT_BUILTINS = set(
    """add am annotate apply archive backfill bisect blame branch bugreport bundle cat-file
    check-attr check-ignore check-mailmap check-ref-format checkout checkout-index cherry
    cherry-pick citool clean clone column commit commit-graph commit-tree config
    count-objects credential credential-cache credential-store daemon describe diagnose diff
    diff-files diff-index diff-pairs diff-tree difftool fast-export fast-import fetch
    fetch-pack filter-branch fmt-merge-msg for-each-ref for-each-repo format-patch fsck
    fsmonitor--daemon gc get-tar-commit-id grep gui hash-object help hook http-backend
    http-fetch http-push index-pack init init-db instaweb interpret-trailers last-modified
    log ls-files ls-remote ls-tree mailinfo mailsplit maintenance merge merge-base merge-file
    merge-index merge-one-file merge-tree mergetool mktag mktree multi-pack-index mv
    name-rev notes p4 pack-objects pack-redundant pack-refs patch-id prune prune-packed pull
    push quiltimport range-diff read-tree rebase receive-pack reflog refs remote repack
    replace replay repo request-pull rerere reset restore rev-list rev-parse revert rm scalar
    send-email send-pack shortlog show show-branch show-index show-ref sparse-checkout stage
    stash status stripspace submodule subtree svn switch symbolic-ref tag unpack-file
    unpack-objects update-index update-ref update-server-info upload-archive upload-pack var
    verify-commit verify-pack verify-tag version whatchanged worktree write-tree""".split()  # noqa: SIM905
)
GIT_OPTIONS_WITH_VALUE = {"--namespace", "--super-prefix", "--attr-source", "--list-cmds"}
PUSH_LONG_OPTIONS_WITH_VALUE = (
    "--repo", "--push-option", "--receive-pack", "--exec", "--recurse-submodules",
)  # fmt: skip
PUSH_DANGEROUS = ("--all", "--mirror", "--branches", "--no-verify")
SAFE_INLINE_CONFIG = re.compile(
    r"^(user\.|color\.|advice\.|i18n\.|log\.|format\.|init\.defaultbranch$|"
    r"push\.(autosetupremote|followtags|gpgsign)$|commit\.gpgsign$|tag\.gpgsign$|"
    r"core\.(quotepath|autocrlf|longpaths|safecrlf|filemode)$|safe\.directory$|"
    r"credential\.helper$|http\.\w+$|pull\.(rebase|ff)$|merge\.ff$|rebase\.autostash$)",
    re.IGNORECASE,
)
"""Inline (``git -c``) or written (``git config``) keys that cannot change push targets or
run commands. Every other key is blocked; ``core.pager`` only with ``cat``/``less``."""
RISKY_GIT_ENV = re.compile(
    r"^(GIT_DIR|GIT_WORK_TREE|GIT_COMMON_DIR|GIT_CONFIG\w*|GIT_EXEC_PATH|GIT_NAMESPACE|"
    r"GIT_SSH\w*|GIT_EDITOR|GIT_SEQUENCE_EDITOR|GIT_PAGER|GIT_ASKPASS|HOME|USERPROFILE|"
    r"XDG_CONFIG_HOME|GH_CONFIG_DIR)$",
    re.IGNORECASE,
)
WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
GH_API_VALUE_FLAGS = {
    "-H", "--header", "-q", "--jq", "-t", "--template", "-p", "--preview", "--hostname", "--cache",
}  # fmt: skip

MUTATIONS = (
    "mergePullRequest", "enablePullRequestAutoMerge", "enqueuePullRequest", "mergeBranch",
    "updateRef", "updateRefs", "createCommitOnBranch", "deleteRef",
    "updateBranchProtectionRule", "deleteBranchProtectionRule", "updateRepositoryRuleset",
    "deleteRepositoryRuleset",
)  # fmt: skip
MUTATION_RE = re.compile(r"\b(?:%s)\b" % "|".join(MUTATIONS))
MERGE_API_RE = re.compile(
    r"pulls?/[^/\s'\"]+/merge\b|/merges\b|\bmerge-upstream\b|git/refs\b|/contents/", re.IGNORECASE
)
WRITE_HINT_RE = re.compile(
    r"(Put|Post|Patch|Delete|Send)Async|Upload(String|Data)"
    r"|(^|\s)(-X\s*|--request[\s=]|--method[\s=]|-Method[\s:]+)?(put|post|patch|delete)\b"
    r"|(^|\s)(-d|--data\S*|--json|-F|--form|-T|-Body|-InFile|-f|--field|--raw-field|--input)(\s|=|$)",
    re.IGNORECASE,
)
CODE_PATTERNS = (
    (
        re.compile(
            r"\bgit\b[\s'\",\]]{1,8}push\b[^\n]{0,200}?(?:^|[\s'\",(\[:=+])(?:refs/heads/)?main\b",
            re.IGNORECASE | re.MULTILINE,
        ),
        "Push auf «main» im Programmcode",
    ),
    (
        re.compile(r"\bgit\b[\s'\",\]]{1,8}push\b[^\n]{0,100}--(all|mirror)\b", re.IGNORECASE),
        "Push aller Zweige im Programmcode",
    ),
    (re.compile(r"\bpr\b[\s'\",]{1,8}merge\b", re.IGNORECASE), "«pr merge» im Programmcode"),
    (MUTATION_RE, "GraphQL-Mutation, die zusammenführt oder Zweige ändert, im Programmcode"),
    (
        re.compile(r"pulls?/[^/\s'\"]+/merge\b|/merges\b|\bmerge-upstream\b", re.IGNORECASE),
        "Pfad, der zusammenführt, im Programmcode",
    ),
    (
        re.compile(
            r"\.claude[\\/]+(hooks|settings(\.local)?\.json)|\.git[\\/]+(hooks|config)\b",
            re.IGNORECASE,
        ),
        "Programmcode greift auf den Schutz von main zu (Hook, Einstellungen, Git-Hooks)",
    ),
    (
        re.compile(
            r"api\.github\.com[^\n]*\b(?:put|post|patch|delete)\b"
            r"|\b(?:put|post|patch|delete)\b[^\n]*api\.github\.com",
            re.IGNORECASE,
        ),
        "schreibender Zugriff auf die GitHub-API im Programmcode",
    ),
)
CURRENT_BRANCH_RE = re.compile(
    r"(?:\$\(|`|\()\s*git\s+(?:branch\s+--show-current|rev-parse\s+--abbrev-ref\s+HEAD"
    r"|symbolic-ref\s+--short\s+(?:-q\s+)?HEAD)\s*(?:\)|`)"
)
TOPLEVEL_RE = re.compile(r"(?:\$\(|`|\()\s*git\s+rev-parse\s+--show-toplevel\s*(?:\)|`)")
DYNAMIC_RE = re.compile(r"[$`%(){}*?\[\]]|@\{")
ASSIGNMENT_RE = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*)\+?=")
ENCODED_OPTION_RE = re.compile(r"^(?:e|ec|en|enc|enco|encod|encode|encoded|encodedc\w*)$")
HEREDOC_RE = re.compile(r"<<(-?)\s*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\2")
HERESTRING_RE = re.compile(r"@(['\"])[ \t]*\r?\n(.*?)\r?\n\1@", re.DOTALL)
SCRIPT_EXTENSIONS = re.compile(r"\.(sh|bash|zsh|ps1|psm1|bat|cmd|py|pyw|js|mjs|cjs|ts|rb|pl|php)$")
SHELL_SCRIPT = re.compile(r"\.(sh|bash|zsh|ps1|psm1|bat|cmd)$", re.IGNORECASE)
HOOK_FILE = os.path.normcase(os.path.realpath(__file__))
INTERPRETER_OPTIONS = {
    # family: (options that take a value, pattern of options that give inline code)
    "python": ({"-W", "-X", "-Q"}, r"^-[a-zA-Z]*[cm]$"),
    "node": (
        {"-r", "--require", "--import", "--loader", "--experimental-loader"},
        r"^(-e|-p|-pe|--eval|--print)$",
    ),
    "ruby": ({"-I", "-r"}, r"^-[a-zA-Z]*e$"),
    "perl": ({"-I"}, r"^-[a-zA-Z]*[eE]$"),
    "php": (set(), r"^-r$"),
    "other": (set(), r"^-(e|c)$"),
}


class Command(NamedTuple):
    """A simple command: its words and how it is connected to its neighbours."""

    words: List[str]
    terminator: str  # the separator after the command, e.g. ";" or "("
    piped_in: bool  # input comes from a pipe
    inputs: List[str]  # heredoc ids, here-string words and files read with «<»
    outputs: List[str]  # files written with «>» or «>>»


# --------------------------------------------------------------------------------------
# Lookups in the real environment (replaced by fakes in the tests)
# --------------------------------------------------------------------------------------


def current_branch(cwd: str) -> Optional[str]:
    """Name of the checked-out branch in ``cwd``, or None (detached HEAD, not a repository)."""
    try:
        result = subprocess.run(
            ["git", "-C", cwd, "symbolic-ref", "--short", "-q", "HEAD"],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    name = result.stdout.strip()
    return name or None


def git_config(cwd: str) -> Config:
    """The whole git configuration seen in ``cwd`` (keys lower case), or empty."""
    try:
        result = subprocess.run(
            ["git", "-C", cwd, "config", "--list", "-z"],
            capture_output=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return {}
    config: Config = {}
    for entry in result.stdout.decode("utf-8", errors="replace").split("\0"):
        if entry:
            key, _, value = entry.partition("\n")
            config.setdefault(key.lower(), []).append(value)
    return config


def gh_aliases() -> Dict[str, str]:
    """Aliases of the GitHub CLI (``gh alias list``), or empty."""
    try:
        result = subprocess.run(
            ["gh", "alias", "list"], capture_output=True, text=True, timeout=5, check=False
        )
    except (OSError, subprocess.SubprocessError):
        return {}
    aliases = {}
    for line in result.stdout.splitlines():
        name, sep, expansion = line.partition(":")
        if sep and name.strip() and " " not in name.strip():
            aliases[name.strip().lower()] = expansion.strip().strip("'\"")
    return aliases


class Context:
    """Lookups (cached) and bookkeeping for one decision."""

    def __init__(self, lookup: BranchLookup, config: ConfigLookup, aliases: AliasLookup) -> None:
        self._lookup = lookup
        self._config = config
        self._aliases = aliases
        self._branch_cache: Dict[str, Optional[str]] = {}
        self._config_cache: Dict[str, Config] = {}
        self._alias_cache: Optional[Dict[str, str]] = None
        self.memo: Dict[Tuple[str, Optional[str], str], Optional[str]] = {}
        self.checks = 0
        self.started = time.monotonic()

    def branch(self, cwd: Optional[str]) -> Optional[str]:
        if not cwd:
            return None
        if cwd not in self._branch_cache:
            self._branch_cache[cwd] = self._lookup(cwd)
        return self._branch_cache[cwd]

    def config(self, cwd: Optional[str]) -> Config:
        if not cwd:
            return {}
        if cwd not in self._config_cache:
            self._config_cache[cwd] = self._config(cwd)
        return self._config_cache[cwd]

    def gh_alias(self, name: str) -> Optional[str]:
        if self._alias_cache is None:
            self._alias_cache = self._aliases()
        return self._alias_cache.get(name.lower())

    def too_slow(self) -> bool:
        return time.monotonic() - self.started > MAX_SECONDS


# --------------------------------------------------------------------------------------
# Reading the command line
# --------------------------------------------------------------------------------------


def extract_blocks(text: str) -> Tuple[str, Dict[str, str]]:
    """Take heredoc bodies and PowerShell here-strings out of the text.

    A heredoc ``<<'EOF' … EOF`` becomes ``<<HEREDOC0`` and a here-string ``@' … '@``
    becomes the word ``HERESTRING0``; the bodies are returned by these names. Whether a body
    is text or code depends on the command that reads it (see :func:`_check_command`).
    """
    blocks: Dict[str, str] = {}

    def here_string(match: "re.Match[str]") -> str:
        name = f"HERESTRING{len(blocks)}"
        blocks[name] = match.group(2)
        return f" {name} "

    text = HERESTRING_RE.sub(here_string, text)
    lines = text.split("\n")
    out: List[str] = []
    index = 0
    while index < len(lines):
        line = lines[index]
        index += 1
        pending: List[Tuple[str, str, bool]] = []

        def heredoc(match: "re.Match[str]", pending: List[Tuple[str, str, bool]] = pending) -> str:
            name = f"HEREDOC{len(blocks) + len(pending)}"
            pending.append((name, match.group(3), match.group(1) == "-"))
            return f"<<{name}"

        new_line = HEREDOC_RE.sub(heredoc, line)
        for name, delimiter, strip_tabs in pending:
            body: List[str] = []
            while index < len(lines):
                candidate = lines[index].rstrip("\r")
                index += 1
                if (candidate.lstrip("\t") if strip_tabs else candidate) == delimiter:
                    break
                body.append(lines[index - 1])
            else:  # no closing delimiter: not a heredoc, keep the text as it was
                return text, {k: v for k, v in blocks.items() if k.startswith("HERESTRING")}
            blocks[name] = "\n".join(body)
        out.append(new_line)
    return "\n".join(out), blocks


def strip_comments(text: str) -> str:
    """Remove shell comments (``# …`` at the start of a word, ``<# … #>``) outside quotes."""
    result: List[str] = []
    quote = ""
    index = 0
    while index < len(text):
        char = text[index]
        if quote:
            result.append(char)
            if char == "\\" and quote == '"' and index + 1 < len(text):
                result.append(text[index + 1])
                index += 1
            elif char == quote:
                quote = ""
        elif char in ("'", '"'):
            quote = char
            result.append(char)
        elif char in ("\\", "`") and index + 1 < len(text) and text[index + 1] != "\n":
            result.append(char + text[index + 1])
            index += 1
        elif text.startswith("<#", index):
            end = text.find("#>", index + 2)
            index = len(text) if end < 0 else end + 1
        elif char == "#" and (not result or result[-1] in " \t\n;&|("):
            end = text.find("\n", index)
            index = len(text) if end < 0 else end - 1
        else:
            result.append(char)
        index += 1
    return "".join(result)


def split_commands(command: str, mode: str = "posix") -> List[Command]:
    """Split a command line into simple commands.

    Separators are ``;``, ``&&``, ``||``, ``|``, ``&``, parentheses, braces of script blocks
    and line breaks. Quotes are respected. Redirections are taken out of the words and
    remembered as inputs and outputs. ``mode`` ``powershell`` has no backslash escapes.
    Raises ValueError for unbalanced quotes.
    """
    lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|()\n<>")
    lexer.whitespace = " \t\r"
    lexer.whitespace_split = True
    lexer.commenters = ""
    if mode == "powershell":
        lexer.escape = ""
    commands: List[Command] = []
    words: List[str] = []
    inputs: List[str] = []
    outputs: List[str] = []
    piped = False
    redirect = ""
    for token in lexer:
        if token and set(token) <= PUNCTUATION:
            if ("<" in token or ">" in token) and not set(token) & set("()"):
                if words and words[-1].isdigit():
                    words.pop()
                redirect = token
                continue
            commands.append(Command(words, token, piped, inputs, outputs))
            piped = token in ("|", "|&")
            words, inputs, outputs, redirect = [], [], [], ""
            continue
        if redirect:
            if "&" not in redirect or not token.isdigit():
                (inputs if "<" in redirect else outputs).append(token)
            redirect = ""
            continue
        for part in _split_braces(token):
            if part in ("{", "}"):
                commands.append(Command(words, part, piped, inputs, outputs))
                words, inputs, outputs, piped = [], [], [], False
            else:
                words.append(part)
    commands.append(Command(words, "", piped, inputs, outputs))
    return [c for c in commands if c.words or c.inputs]


def _split_braces(word: str) -> List[str]:
    """``{git`` → ``{``, ``git``; ``main}`` → ``main``, ``}``. Brace expansion stays whole."""
    if "{" in word and "}" in word and word not in ("{", "}"):
        return [word]  # {a,b}, ${x}, @{u}: computed by the shell
    parts: List[str] = []
    if len(word) > 1 and word.startswith("{"):
        parts.append("{")
        word = word[1:]
    if len(word) > 1 and word.endswith("}"):
        return [*parts, word[:-1], "}"]
    return [*parts, word]


def program_name(word: str) -> str:
    """``C:\\Program Files\\Git\\cmd\\git.exe`` → ``git``; lower case, without extension."""
    name = re.split(r"[\\/]", word)[-1].lower()
    for extension in (".exe", ".cmd", ".bat", ".com"):
        if name.endswith(extension):
            return name[: -len(extension)]
    return name


def is_path(word: str) -> bool:
    return bool(re.search(r"[\\/]", word)) or bool(SCRIPT_EXTENSIONS.search(word.lower()))


def is_dynamic(word: str) -> bool:
    """True if the shell computes the word at run time (variable, substitution, glob)."""
    if DYNAMIC_RE.search(word):
        return True
    return word.startswith("@") and word != "@" and not word.startswith("@:")


def is_main_ref(word: str) -> bool:
    """True if a push destination or ref name means ``main`` (``refs/heads/main`` …)."""
    ref = word.strip().lstrip("+")
    if ":" in ref:
        ref = ref.rsplit(":", 1)[1]
    ref = ref.lower()
    for prefix in ("refs/heads/", "heads/"):
        if ref.startswith(prefix):
            ref = ref[len(prefix) :]
    return ref == PROTECTED_BRANCH


def is_main(branch: Optional[str]) -> bool:
    return branch is not None and branch.lower() == PROTECTED_BRANCH


def looks_like_code(word: str) -> bool:
    """True if a single word could itself be a command line (``bash -c 'git push …'``)."""
    return bool(re.search(r"\s|\$\(|`|\$\{?IFS", word))


def _flat_tokens(words: List[str]) -> List[str]:
    return [t for w in words for t in re.split(r"[\s,]+", w) if t]


def _variants(text: str) -> List[str]:
    """The text and the forms a shell would see after removing continuations and escapes."""
    variants = [text]
    joined = re.sub(r"[\\`^]\r?\n", " ", text)
    glued = re.sub(r"[\\`^]\r?\n", "", text)  # bash: "ma\<newline>in" is "main"
    for candidate in (
        joined,
        glued,
        re.sub(r"`(.)", r"\1", joined, flags=re.S),
        joined.replace("^", ""),
    ):
        if candidate not in variants:
            variants.append(candidate)
    return variants


def _strip_prefix(words: List[str]) -> Tuple[List[str], List[str], List[str]]:
    """Split off variable assignments and wrapper words. Returns (values, names, rest).

    PowerShell assignments (``$x = git status``) count as well: the rest is the command.
    """
    values: List[str] = []
    names: List[str] = []
    index = 0
    while index < len(words):
        word = words[index]
        match = ASSIGNMENT_RE.match(word) or re.match(r"^\$(?:env:)?(\w+)\+?=", word, re.I)
        if match:  # A=1, $env:A=1, $a=1
            names.append(match.group(1))
            values.append(word[match.end() :])
        elif (
            re.match(r"^\$[\w:]+$", word)
            and index + 1 < len(words)
            and words[index + 1] in ("=", "+=")
        ):  # PowerShell: $a = …, $env:A = …
            names.append(word[1:].split(":")[-1])
            values.append(words[index + 2] if index + 2 < len(words) else "")
            index += 1
        elif word.lower() not in PREFIX_WORDS:
            break
        index += 1
    return values, names, words[index:]


def data_indices(words: List[str]) -> Set[int]:
    """Indices of words that are only text (messages, titles, search patterns, file names).

    A word that runs a command substitution (``$(…)``, backticks) is never only text.
    """
    if not words:
        return set()
    program = program_name(words[0])
    data: Set[int] = set()
    if program in DATA_PROGRAMS:
        data = set(range(1, len(words)))
    elif len(words) == 1 and re.search(r"\s", words[0]):
        data = {0}  # a bare string is output, not a program
    elif program == "git" or program.startswith("git-"):
        if "grep" in words[1:4]:
            data = set(range(words.index("grep") + 1, len(words)))
        data |= _flag_values(words, GIT_DATA_FLAGS, r"^-[a-zA-Z]*m$")
    elif program == "gh":
        if "api" in words[1:3]:
            data |= _flag_values(words, {"-f", "--raw-field", "-F", "--field"}, None)
        else:
            data |= _flag_values(words, GH_DATA_FLAGS, None)
    elif program in ("pytest", "py.test") or "pytest" in words[:3]:
        data |= _flag_values(words, {"-k", "-m"}, None)
    for start, word in enumerate(words):  # python -c CODE, also after «uv run»
        name = program_name(word)
        if INTERPRETER_RE.match(name) and _exec_position(words, start):
            code = INTERPRETER_OPTIONS[_family(name)][1]
            for index in range(start + 1, len(words) - 1):
                if re.match(code, words[index]):
                    data.add(index + 1)  # inline code: scanned as program code, not as shell
                    break
            break
    return {i for i in data if "$(" not in words[i] and "`" not in words[i]}


def _flag_values(words: List[str], flags: Set[str], cluster: Optional[str]) -> Set[int]:
    data: Set[int] = set()
    for index, word in enumerate(words):
        takes_next = word in flags or (cluster is not None and re.match(cluster, word))
        if takes_next and index + 1 < len(words):
            data.add(index + 1)
        elif any(word.startswith(flag + "=") for flag in flags if flag.startswith("--")):
            data.add(index)
    return data


def _family(program: str) -> str:
    if program.startswith(("python", "pypy")) or program in ("py", "pythonw"):
        return "python"
    if program in ("node", "nodejs", "deno", "bun"):
        return "node"
    return program if program in ("ruby", "perl", "php") else "other"


def _join(cwd: Optional[str], path: str) -> Optional[str]:
    if cwd is None or is_dynamic(path):
        return None
    path = path.replace("\\", "/")  # Windows paths also on Linux; Windows accepts «/»
    return os.path.normpath(os.path.join(cwd, os.path.expanduser(path)))


# --------------------------------------------------------------------------------------
# The decision
# --------------------------------------------------------------------------------------


def find_violation(
    command: str,
    cwd: Optional[str],
    lookup: BranchLookup = current_branch,
    config: ConfigLookup = git_config,
    aliases: AliasLookup = gh_aliases,
    shell: str = "bash",
) -> Optional[str]:
    """Return the reason why ``command`` must be blocked, or None if it is allowed.

    Args:
        command: The command line Claude wants to run (Bash or PowerShell).
        cwd: Working directory of the session (None if unknown).
        lookup: Function that returns the checked-out branch for a directory.
        config: Function that returns the git configuration for a directory.
        aliases: Function that returns the aliases of the GitHub CLI.
        shell: ``bash`` or ``powershell`` (the tool that will run the command).
    """
    if len(command) > MAX_COMMAND_LENGTH:
        return f"Befehlszeile länger als {MAX_COMMAND_LENGTH} Zeichen: nicht prüfbar"
    context = Context(lookup, config, aliases)
    mode = "powershell" if shell.lower() == "powershell" else "posix"
    return _check_line(command, cwd, context, mode, 0)


def _check_line(
    text: str, cwd: Optional[str], ctx: Context, mode: str, depth: int
) -> Optional[str]:
    """Check one command line (also used for nested command lines and scripts)."""
    if depth > MAX_DEPTH:
        return "Befehl zu tief verschachtelt, nicht prüfbar"
    key = (text, cwd, mode)
    if key in ctx.memo:
        return ctx.memo[key]
    ctx.checks += 1
    if ctx.checks > MAX_CHECKS or ctx.too_slow():
        return "Befehlszeile zu aufwendig, nicht prüfbar. Einfacher schreiben"
    reason = None
    body, blocks = extract_blocks(text)
    body = strip_comments(body)
    for variant in _variants(body):
        reason = _check_variant(variant, blocks, cwd, ctx, mode, depth)
        if reason:
            break
    ctx.memo[key] = reason
    return reason


def _check_variant(
    text: str, blocks: Dict[str, str], cwd: Optional[str], ctx: Context, mode: str, depth: int
) -> Optional[str]:
    if not re.search(r"\b(cd|chdir|pushd|set-location|sl)\b|\s-C\s", text, re.IGNORECASE):
        text = CURRENT_BRANCH_RE.sub("HEAD", text)
    other = "posix" if mode == "powershell" else "powershell"
    primary = _parse(text, mode)
    if primary is None:
        return _coarse_line(text)
    reason = _check_commands(primary, blocks, cwd, ctx, mode, depth, True)
    if reason:
        return reason
    # The other shell's reading (nested shells); Windows paths keep their separators.
    secondary = _parse(text.replace("\\", "/") if mode == "powershell" else text, other)
    if secondary is None:
        return None
    return _check_commands(secondary, blocks, cwd, ctx, other, depth, False)


def _parse(text: str, mode: str) -> Optional[List[Command]]:
    for suffix in ("", "'", '"'):
        try:
            return split_commands(text + suffix, mode)
        except ValueError:
            continue
    return None


def _coarse_line(text: str) -> Optional[str]:
    """Last resort for a command line that cannot be read: search the text."""
    reason = _scan_code(text)
    if reason:
        return f"{reason} (Befehlszeile nicht lesbar)"
    reason = _token_rule(re.split(r"[\s,;&|()'\"]+", text))
    return f"{reason} (Befehlszeile nicht lesbar)" if reason else None


def _new_state(cwd: Optional[str], primary: bool) -> dict:
    return {
        "cwd": cwd,
        "stack": [],
        "branches": {},
        "previous": {},
        "config": {},
        "vars": {},
        "risky_env": [],
        "files": {},
        "primary": primary,
    }


def _check_commands(
    commands: List[Command],
    blocks: Dict[str, str],
    cwd: Optional[str],
    ctx: Context,
    mode: str,
    depth: int,
    primary: bool,
) -> Optional[str]:
    stdin_code = any(_reads_code_from_stdin(c) for c in commands)
    state = _new_state(cwd, primary)
    for command in commands:
        _remember_written_file(command, blocks, state)
    for command in commands:
        reason = _check_command(command, blocks, state, ctx, mode, depth, stdin_code)
        if reason:
            return reason
    whole = " ".join(w for c in commands for w in c.words)
    if MERGE_API_RE.search(whole) and re.search(
        r"(Put|Post|Patch|Delete|Send)Async|Upload(String|Data)", whole
    ):  # .NET calls in PowerShell: method and address end up in different commands
        return "Schreibender Aufruf auf einen Pfad, der zusammenführt oder Zweige ändert"
    if stdin_code:
        words = " ".join(w for c in commands for w in c.words)
        reason = _scan_code(words) or _scan_files_fed_to_shell(commands, cwd, ctx, depth)
        if reason:
            return reason
    return None


def _remember_written_file(command: Command, blocks: Dict[str, str], state: dict) -> None:
    """``cat > x.sh <<EOF …`` or ``echo … > x.py``: remember the content for a later run."""
    if not command.outputs or not command.words:
        return
    program = program_name(command.words[0])
    content = " ".join(blocks.get(name, "") for name in command.inputs)
    if program in ("echo", "printf", "write-output"):
        content += " " + " ".join(command.words[1:])
    for target in command.outputs:
        full = _join(state["cwd"], target)
        if full:
            state["files"][os.path.normcase(full)] = content


def _check_command(
    command: Command,
    blocks: Dict[str, str],
    state: dict,
    ctx: Context,
    mode: str,
    depth: int,
    stdin_code: bool,
) -> Optional[str]:
    """Check one simple command."""
    reason = _check_inputs(command, blocks, state, ctx, mode, depth, stdin_code)
    if reason:
        return reason
    for target in command.outputs:
        if is_protected_path(target):
            return f"Schreiben nach «{target}» ändert den Schutz von main. Das machen nur Menschen"
    values, env_names, words = _strip_prefix(_resolve_vars(command.words, state))
    for value, name in zip(values, env_names[: len(values)]):  # noqa: B905 (Python 3.8)
        if looks_like_code(value):
            reason = _check_line(value, state["cwd"], ctx, mode, depth + 1)
            if reason:
                return reason
        _remember_var(name, value, state)
    if any(RISKY_GIT_ENV.match(n) for n in env_names):
        state["risky_env"].extend(n for n in env_names if RISKY_GIT_ENV.match(n))
    if not words:
        return None
    program = program_name(words[0])
    if program in CD_COMMANDS | PUSHD | POPD:
        _change_directory(program, words, state)
        return None
    if program in ("export", "set", "setx") or words[0].lower().startswith("$env:"):
        names = [re.split(r"[=:]", w.replace("$env:", ""), maxsplit=1)[0] for w in words[1:]]
        names += [words[0][5:]] if words[0].lower().startswith("$env:") else []
        state["risky_env"].extend(n for n in names if RISKY_GIT_ENV.match(n))
    data = set() if stdin_code else data_indices(words)

    reason = _token_rule(_flat_tokens([w for i, w in enumerate(words) if i not in data]))
    if reason:
        return reason
    if is_dynamic(words[0]) and _mentions_push_or_merge(words):
        return f"Befehl «{words[0]}» ist eine Variable oder ein Ausdruck: nicht prüfbar"
    reason = _check_self_protection(words, data, command, state)
    if reason:
        return reason
    plain = " ".join(w for i, w in enumerate(words) if i not in data)
    api_text = program not in ("git",)  # git fetch origin pull/8/merge reads, it does not merge
    if MUTATION_RE.search(plain) or (
        api_text and MERGE_API_RE.search(plain) and WRITE_HINT_RE.search(plain)
    ):
        return "API-Aufruf, der zusammenführt oder Zweige ändert"
    for index, word in enumerate(words):
        if index in data or index == 0 or not looks_like_code(word):
            continue
        reason = _check_line(word, state["cwd"], ctx, _mode_for(words, mode), depth + 1)
        if reason:
            return reason
        if re.search(r"\b(checkout|switch|rebase|symbolic-ref|branch)\b", word):
            state["branches"][state["cwd"]] = UNKNOWN  # a nested shell may change the branch

    for index in range(len(words)):
        if index in data:
            continue
        reason = _check_program(words, index, command, state, ctx, mode, depth)
        if reason:
            return reason
    return None


def _check_self_protection(
    words: List[str], data: Set[int], command: Command, state: dict
) -> Optional[str]:
    """The guard protects itself: no command may change or delete its files (decision 0011).

    Allowed are only programs that read (``cat``, ``git diff`` …) and running a guard script
    (``bash .claude/hooks/session_start.sh``). A patch that touches the guard is blocked too.
    """
    program = program_name(words[0])
    subcommand = next((w.lower() for w in words[1:] if not w.startswith("-")), "")
    if program == "patch" or (program == "git" and subcommand in ("apply", "am")):
        names = [w for w in words[1:] if not w.startswith("-") and w.lower() not in ("apply", "am")]
        for name in names + list(command.inputs):
            text = _read_text(name, state)
            if text is None or any(is_protected_path(t) for t in re.split(r"[\s\"']+", text)):
                return f"Patch «{name}» ändert den Schutz von main oder ist nicht lesbar"
    messages = data if program in ("git", "gh") else set()  # commit messages, PR texts
    skip = messages | _expression_indices(program, words)  # jq filters, sed scripts, patterns
    mentioned = [w for i, w in enumerate(words) if i > 0 and i not in skip and is_protected_path(w)]
    deleting = any(w in ("-delete", "-exec", "-execdir", "-ok", "-okdir") for w in words)
    if program == "find" and deleting:
        names = [w for w in words[1:] if w.strip("'\"") in GUARD_FILE_NAMES]
        if names or mentioned:
            return f"«find … -delete/-exec» trifft «{(names or mentioned)[0]}», den Schutz von main"
    if state.get("in_guard") and not _reads_only(program, subcommand, words):
        return (
            "Befehl in einem Ordner des Schutzes (.claude, .claude/hooks, .git). Den Schutz ändern "
            "nur Menschen (Entscheid 0011)"
        )
    if not mentioned or _reads_only(program, subcommand, words):
        return None
    if program in COPY_PROGRAMS and not is_protected_path(_copy_destination(words)):
        return None  # copies the guard elsewhere; the guard itself stays unchanged
    if _is_runner(program):
        script = next((w for w in words[1:] if not w.startswith("-") and w != "run"), None)
        if all(w == script for w in mentioned):
            return None  # runs a guard script, does not change it
    return (
        f"«{words[0]}» berührt «{mentioned[0]}». Den Schutz (Hook, Einstellungen, Git-Hooks) "
        "ändern nur Menschen (Entscheid 0011)"
    )


GUARD_FILE_NAMES = {
    "guard_git.py", "guard_git.sh", "session_start.sh", "pre-push", "settings.json",
    "settings.local.json",
}  # fmt: skip
COPY_PROGRAMS = {"cp", "copy", "copy-item", "cpi"}
EXPRESSION_FLAGS = {"--jq", "-q", "--template", "-t", "-e", "--expression", "--regexp"}


def _expression_indices(program: str, words: List[str]) -> Set[int]:
    """Words that are expressions, not paths: jq filters, sed and awk scripts, search patterns."""
    found = {i + 1 for i, w in enumerate(words[:-1]) if w in EXPRESSION_FLAGS}
    found |= {i for i, w in enumerate(words) if re.match(r"^--(jq|template|expression)=", w)}
    scripted = ("sed", "awk", "gawk", "perl", "jq", "grep", "egrep", "fgrep", "rg", "findstr")
    if program in scripted and not found:  # without -e, the first argument is the expression
        first = next((i for i, w in enumerate(words) if i > 0 and not w.startswith("-")), None)
        if first is not None:
            found.add(first)
    return found


def _reads_only(program: str, subcommand: str, words: List[str]) -> bool:
    """True if the command only reads files (``sed -n``, ``awk``, ``git diff`` …)."""
    if program in READ_ONLY_PROGRAMS or (program == "git" and subcommand in READ_ONLY_GIT):
        return True
    in_place = any(w.startswith(("-i", "--in-place")) or w == "inplace" for w in words)
    if program in ("sed", "awk", "gawk", "perl", "nl", "test-path") and not in_place:
        return True
    if program == "find" and not any(w in ("-delete", "-exec", "-execdir", "-ok") for w in words):
        return True
    return INTERPRETER_RE.match(program) is not None and "json.tool" in words


def _copy_destination(words: List[str]) -> str:
    """Target of ``cp a b`` or ``Copy-Item -Path a -Destination b``."""
    for index, word in enumerate(words[:-1]):
        if word.lower() in ("-destination", "-target-directory", "-t"):
            return words[index + 1]
    positional = [w for w in words[1:] if not w.startswith("-")]
    return positional[-1] if positional else ""


def _check_program(
    words: List[str],
    index: int,
    command: Command,
    state: dict,
    ctx: Context,
    mode: str,
    depth: int,
) -> Optional[str]:
    """Check ``words[index:]`` if ``words[index]`` is a program the hook knows."""
    word = words[index]
    name = program_name(word)
    if index > 0 and program_name(words[index - 1]) in LOOKUP_COMMANDS:
        return None
    tail = words[index:]
    dynamic_tail = "(" in command.terminator
    cwd_change = _cwd_option(words[:index] if index else [], tail)
    saved = state["cwd"]
    if cwd_change is not None:
        state["cwd"] = _join(state["cwd"], cwd_change)
    try:
        if name == "git" or (name.startswith("git-") and not SCRIPT_EXTENSIONS.search(name)):
            return _check_git(tail, state, ctx, depth, dynamic_tail)
        if name == "gh":
            return _check_gh(tail, state, ctx, depth, dynamic_tail)
        if name in HTTP_CLIENTS:
            return _check_http(tail)
        if name in PS_START:
            return _check_start(tail, state, ctx, mode, depth)
        if name in XARGS:
            return _check_xargs(tail)
        if not _exec_position(words, index):
            return None
        if name in EVAL_COMMANDS:
            return _check_eval(tail, state, ctx, mode, depth, dynamic_tail)
        if name in SOURCE_COMMANDS and index == 0 and len(tail) > 1:
            return _check_script(tail[1], state, ctx, depth, must_exist=True)
        if _is_runner(name):
            return _check_runner(tail, state, ctx, depth)
        if index == 0 and is_path(word) and SCRIPT_EXTENSIONS.search(word.lower()):
            return _check_script(word, state, ctx, depth, must_exist=False)
        return None
    finally:
        state["cwd"] = saved


def _cwd_option(before: List[str], tail: List[str]) -> Optional[str]:
    """Directory set by a wrapper: ``env -C dir``, ``uv run --directory dir`` …"""
    for words in (before, tail):
        for index, word in enumerate(words[:-1]):
            low = word.lower()
            if words is before and word in ("-C", "--chdir"):
                return words[index + 1]  # env -C dir (env itself is already stripped)
            if low in ("--directory", "--project", "-workingdirectory", "-wd"):
                return words[index + 1]
        for word in words:
            match = re.match(r"^(--chdir|--directory|-workingdirectory)[=:](.+)$", word, re.I)
            if match:
                return match.group(2)
    return None


def _check_inputs(
    command: Command,
    blocks: Dict[str, str],
    state: dict,
    ctx: Context,
    mode: str,
    depth: int,
    stdin_code: bool,
) -> Optional[str]:
    """Heredocs, here-strings and files read with «<»: code only for shells and interpreters."""
    _, _, words = _strip_prefix(command.words)
    runs = [
        i
        for i, w in enumerate(words)
        if _exec_position(words, i) and _reads_stdin(program_name(w), words[i + 1 :])
    ]
    reader = program_name(words[runs[0]]) if runs else ""
    texts = [blocks[n] for n in command.inputs if n in blocks]
    texts += [blocks[w] for w in command.words if w.startswith("HERESTRING") and w in blocks]
    for text in texts:
        if not (reader or stdin_code or "$(" in text):
            continue  # text for cat, git commit -F -, gh --body-file - …
        if reader and INTERPRETER_RE.match(reader):
            reason = _scan_code(text)
        else:
            reason = _check_line(text, state["cwd"], ctx, mode, depth + 1) or _scan_code(text)
        if reason:
            return reason
    if reader:
        for name in command.inputs:
            if name not in blocks:
                reason = _check_script(name, state, ctx, depth, must_exist=True)
                if reason:
                    return reason
    return None


def _resolve_vars(words: List[str], state: dict) -> List[str]:
    """Replace ``$NAME``, ``${NAME}`` and ``$env:NAME`` by values set earlier in the line."""
    resolved = []
    for word in words:
        match = re.fullmatch(r"\$(?:\{(\w+)\}|env:(\w+)|(\w+))", word)
        name = match and (match.group(1) or match.group(2) or match.group(3))
        resolved.append(state["vars"].get(name, word) if name else word)
    return resolved


def _remember_var(name: str, value: str, state: dict) -> None:
    if value and not is_dynamic(value) and not re.search(r"\s", value):
        state["vars"][name] = value
    else:
        state["vars"].pop(name, None)


def _is_runner(name: str) -> bool:
    return bool(
        name in SHELLS
        or name in POWERSHELLS
        or name in OTHER_SHELLS
        or name in SCRIPT_RUNNERS
        or INTERPRETER_RE.match(name)
    )


def _exec_position(words: List[str], index: int) -> bool:
    """True if ``words[index]`` is a program that runs, not an argument (``uv python list``)."""
    if index == 0 or all(w.startswith("-") for w in words[:index]):
        return True
    return any(program_name(w) in EXEC_PREFIXES for w in words[max(0, index - 3) : index])


def _mode_for(words: List[str], mode: str) -> str:
    names = {program_name(w) for w in words}
    if names & SHELLS:
        return "posix"
    if names & (POWERSHELLS | {"cmd", "iex", "invoke-expression"}):
        return "powershell"
    return mode


def _mentions_push_or_merge(words: List[str]) -> bool:
    return any(t.lower() in ("push", "merge", "api") for t in _flat_tokens(words[1:]))


def _token_rule(tokens: List[str]) -> Optional[str]:
    """Words that mean a push to main or a merge, whatever program runs them."""
    lower = [t.lower() for t in tokens]
    for index, token in enumerate(lower):
        if token in ("push", "send-pack", "http-push") and any(
            is_main_ref(t) for t in tokens[index + 1 :]
        ):
            return f"Push auf «main» erkannt («{' '.join(tokens[index : index + 4])}»)"
        helping = "--help" in lower or "-h" in lower
        if token == "pr" and lower[index + 1 : index + 2] == ["merge"] and not helping:
            return "«pr merge» erkannt. Zusammenführen machen nur Menschen"
    return None


def _change_directory(program: str, words: List[str], state: dict) -> None:
    args = [w for w in words[1:] if not w.startswith("-")]
    if program in POPD:
        state["cwd"] = state["stack"].pop() if state["stack"] else None
        return
    if program in PUSHD:
        state["stack"].append(state["cwd"])
    if "-" in words[1:]:
        state["cwd"] = None
    elif not args:
        if program in ("cd", "chdir"):
            state["cwd"] = os.path.expanduser("~")
    elif TOPLEVEL_RE.fullmatch(args[0]) or args[0] in ('"$(git rev-parse --show-toplevel)"',):
        state["in_guard"] = False  # the top of the same working tree: same branch
    else:
        target = args[0]
        inside = state.get("in_guard") and not re.match(r"^(\.\.|[/\\~]|[A-Za-z]:)", target)
        state["in_guard"] = bool(is_protected_path(target) or inside)
        state["cwd"] = _join(state["cwd"], target)


# --------------------------------------------------------------------------------------
# git
# --------------------------------------------------------------------------------------


def _branch_of(state: dict, ctx: Context, cwd: Optional[str]) -> Optional[str]:
    if cwd in state["branches"]:
        return state["branches"][cwd]
    return ctx.branch(cwd)


def _set_branch(state: dict, ctx: Context, cwd: Optional[str], branch: Optional[str]) -> None:
    state["previous"][cwd] = _branch_of(state, ctx, cwd)
    state["branches"][cwd] = branch if branch is not None else UNKNOWN


def _risky_config(entry: str) -> bool:
    key, _, value = entry.partition("=")
    key = key.strip().lower()
    if key == "core.pager":
        return value.strip().lower() not in ("cat", "less", "more", "")
    return not SAFE_INLINE_CONFIG.match(key)


def _check_git(
    words: List[str],
    state: dict,
    ctx: Context,
    depth: int,
    dynamic_tail: bool = False,
) -> Optional[str]:
    """Reason to block a ``git …`` command, or None. Updates the simulated branch."""
    program = program_name(words[0])
    if program.startswith("git-") and program != "git":
        words = ["git", program[4:], *words[1:]]
    custom_dir = bool(state["risky_env"])
    git_cwd = state["cwd"]
    inline: List[str] = []
    index = 1
    while index < len(words) and words[index].startswith("-"):
        option = words[index]
        value = words[index + 1] if index + 1 < len(words) else ""
        if option == "-C":
            git_cwd = _join(git_cwd, value)
            index += 2
            continue
        if option == "-c":
            inline.append(value)
            index += 2
            continue
        if option.startswith("-c") and "=" in option:
            inline.append(option[2:])
        elif option.startswith("--config-env"):
            inline.append(option.partition("=")[2] or value)
            index += 1 if "=" in option else 2
            continue
        elif option in ("--git-dir", "--work-tree"):
            custom_dir = True
            index += 2
            continue
        elif option.startswith(("--git-dir=", "--work-tree=", "--exec-path=")):
            custom_dir = True
        index += 2 if option in GIT_OPTIONS_WITH_VALUE else 1
    if index >= len(words):
        return "«git» mit berechneten Argumenten: nicht prüfbar" if dynamic_tail else None
    subcommand, args = words[index], words[index + 1 :]
    if is_dynamic(subcommand):
        return f"Git-Befehl «{subcommand}» ist eine Variable oder ein Ausdruck: nicht prüfbar"
    risky = [c for c in inline if _risky_config(c)]
    if risky:
        return f"«git -c {risky[0]}» kann Push-Ziele, Aliase, Hooks oder Befehle ändern"
    name = subcommand.lower()
    if name.startswith("remote-"):
        return f"«git {name}» spricht direkt mit dem Server"
    if name not in GIT_BUILTINS:
        if custom_dir:
            return f"Git-Alias «{name}» mit eigener Git-Umgebung: nicht prüfbar"
        return _check_git_alias(name, args, git_cwd, state, ctx, depth, dynamic_tail)
    if name in ("checkout", "switch"):
        _simulate_checkout(args, git_cwd, state, ctx)
    elif name == "branch":
        _simulate_branch(args, git_cwd, state, ctx)
    elif name == "rebase":
        positional = [a for a in args if not a.startswith("-")]
        if len(positional) >= 2:
            _set_branch(
                state, ctx, git_cwd, UNKNOWN if is_dynamic(positional[1]) else positional[1]
            )
    elif name == "symbolic-ref" and len(args) >= 2 and args[0] == "HEAD":
        _set_branch(state, ctx, git_cwd, args[1].replace("refs/heads/", "", 1))
    elif name in ("worktree", "clone"):
        _simulate_new_tree(name, args, git_cwd, state)
    elif name == "config":
        return _check_config(args, state)
    elif name == "remote" and args[:1] == ["add"] and any(a.startswith("--mirror") for a in args):
        return "«git remote add --mirror» macht jeden Push zu einem Push aller Zweige"
    elif name == "push":
        if custom_dir:
            return "Push mit eigener Git-Umgebung (GIT_DIR, GIT_CONFIG …): nicht prüfbar"
        return _check_push(args, git_cwd, state, ctx, dynamic_tail)
    elif name in ("send-pack", "http-push", "receive-pack"):
        return f"«git {name}» pusht an «git push» vorbei"
    elif name == "subtree" and args[:1] == ["push"]:
        if any(is_main_ref(a) or is_dynamic(a) for a in args[1:]):
            return "«git subtree push» auf «main»"
    elif name == "merge":
        branch = _branch_of(state, ctx, git_cwd)
        sync = "--ff-only" in args and any(
            a in ("origin/main", "@{u}", "@{upstream}") for a in args
        )
        if is_main(branch) and not sync and not any(a in ("--abort", "--quit") for a in args):
            return f"«git merge» auf «{PROTECTED_BRANCH}». Zusammenführen machen nur Menschen"
    elif name == "pull":
        positional = [a for a in args if not a.startswith("-")]
        others = [a for a in positional[1:] if not is_main_ref(a)]
        if is_main(_branch_of(state, ctx, git_cwd)) and others:
            return f"«git pull … {others[0]}» führt einen anderen Zweig in «main» zusammen"
    return None


def _git_config(cwd: Optional[str], state: dict, ctx: Context) -> Config:
    merged = {key: list(values) for key, values in ctx.config(cwd).items()}
    for key, values in state["config"].items():
        merged.setdefault(key, []).extend(values)
    return merged


def _check_git_alias(
    name: str,
    args: List[str],
    git_cwd: Optional[str],
    state: dict,
    ctx: Context,
    depth: int,
    dynamic_tail: bool,
) -> Optional[str]:
    """A git alias is checked as the command it stands for."""
    values = _git_config(git_cwd, state, ctx).get(f"alias.{name}")
    if not values:
        return None
    expansion = values[-1].strip()
    if depth >= MAX_DEPTH:
        return "Git-Alias zu tief verschachtelt, nicht prüfbar"
    if expansion.startswith("!"):
        line = expansion[1:] + " " + " ".join(shlex.quote(a) for a in args)
        reason = _check_line(line, git_cwd, ctx, "posix", depth + 1)
        if re.search(r"\b(checkout|switch|rebase|branch)\b", expansion):
            state["branches"][git_cwd] = UNKNOWN
    else:
        try:
            expanded = shlex.split(expansion)
        except ValueError:
            return f"Git-Alias «{name}» nicht lesbar"
        reason = _check_git(["git", *expanded, *args], state, ctx, depth + 1, dynamic_tail)
    return f"Git-Alias «{name}» = «{expansion}»: {reason}" if reason else None


def _simulate_checkout(args: List[str], cwd: Optional[str], state: dict, ctx: Context) -> None:
    """Remember which branch a ``git checkout``/``git switch`` earlier in the line selects."""
    if "--" in args and args.index("--") < len(args) - 1:
        return  # git checkout <ref> -- <paths>: files only
    args = [a for a in args if a != "--"]
    if "-" in args or any("@{-" in a for a in args):
        previous = state["previous"].get(cwd)
        _set_branch(state, ctx, cwd, previous if previous else UNKNOWN)
        return
    for index, arg in enumerate(args):
        match = re.match(r"^(-[bBcC]|--create|--force-create|--orphan)(=?)(.*)$", arg)
        if match:
            value = match.group(3) or (args[index + 1] if index + 1 < len(args) else "")
            _set_branch(state, ctx, cwd, UNKNOWN if is_dynamic(value) or not value else value)
            rest = [
                a for a in args[index + 1 + (0 if match.group(3) else 1) :] if not a.startswith("-")
            ]
            if rest and is_main_ref(rest[0].split("/")[-1]) and "--no-track" not in args:
                state["config"].setdefault(f"branch.{value.lower()}.merge", []).append(
                    "refs/heads/main"
                )
            return
    names = [arg for arg in args if not arg.startswith("-")]
    if len(names) != 1:
        return
    name = names[0]
    tracking = any(a in ("-t", "--track") or a.startswith("--track=") for a in args)
    if is_dynamic(name) or "--detach" in args or "-d" in args:
        _set_branch(state, ctx, cwd, UNKNOWN)
    elif tracking:
        _set_branch(state, ctx, cwd, name.split("/")[-1])
    else:
        _set_branch(state, ctx, cwd, name)


def _simulate_branch(args: List[str], cwd: Optional[str], state: dict, ctx: Context) -> None:
    """``git branch -m/-M`` renames, ``-u``/``--set-upstream-to`` sets the upstream."""
    positional = [a for a in args if not a.startswith("-")]
    if any(a in ("-m", "-M", "--move") or re.match(r"^-[a-zA-Z]*[mM]$", a) for a in args):
        if len(positional) == 1:
            _set_branch(state, ctx, cwd, positional[0])
        elif len(positional) >= 2 and positional[0] == _branch_of(state, ctx, cwd):
            _set_branch(state, ctx, cwd, positional[1])
    for index, arg in enumerate(args):
        target = None
        if arg in ("-u", "--set-upstream-to") and index + 1 < len(args):
            target = args[index + 1]
        elif arg.startswith("--set-upstream-to="):
            target = arg.split("=", 1)[1]
        if target is not None:
            branch = (_branch_of(state, ctx, cwd) or "").lower()
            merge = "refs/heads/main" if is_main_ref(target.split("/")[-1]) else target
            state["config"].setdefault(f"branch.{branch}.merge", []).append(merge)


def _simulate_new_tree(name: str, args: List[str], cwd: Optional[str], state: dict) -> None:
    """``git worktree add``/``git clone``: the new directory has a branch of its own."""
    positional = [a for a in args if not a.startswith("-")]
    if name == "worktree" and positional[:1] == ["add"] and len(positional) >= 2:
        directory = _join(cwd, positional[1])
        new = next((args[i + 1] for i, a in enumerate(args[:-1]) if a in ("-b", "-B")), None)
        branch = new or (positional[2] if len(positional) > 2 else None)
        if directory:
            state["branches"][directory] = branch or UNKNOWN
    elif name == "clone" and len(positional) >= 2:
        directory = _join(cwd, positional[1])
        if directory:
            state["branches"][directory] = UNKNOWN


def _check_config(args: List[str], state: dict) -> Optional[str]:
    """``git config <key> <value>``: block keys that change pushes, hooks or commands."""
    rest = args[1:] if args[:1] in (["set"], ["--add"]) else args
    positional: List[str] = []
    skip = False
    for arg in rest:
        if skip:
            skip = False
        elif arg in ("--file", "-f", "--blob", "--type", "--default", "--comment"):
            skip = True
        elif not arg.startswith("-"):
            positional.append(arg)
    if any(a in ("--unset", "--unset-all", "--get", "--get-all", "--list", "-l") for a in rest):
        return None
    if len(positional) >= 2:
        key, value = positional[0].lower(), positional[1]
        if key.startswith("alias."):
            state["config"].setdefault(key, []).append(value)
            return None
        if _risky_config(f"{key}={value}"):
            return f"«git config {key}» kann Push-Ziele, Hooks oder Befehle ändern"
    return None


def _push_option(arg: str) -> str:
    """Full name of a long push option, also for abbreviations git accepts (``--mirr``)."""
    if not arg.startswith("--") or len(arg) < 4:
        return arg
    name = arg.split("=", 1)[0]
    for full in PUSH_DANGEROUS + PUSH_LONG_OPTIONS_WITH_VALUE + ("--delete", "--tags"):
        if full.startswith(name):
            return full + arg[len(name) :]
    return arg


def _check_push(
    args: List[str],
    git_cwd: Optional[str],
    state: dict,
    ctx: Context,
    dynamic_tail: bool,
) -> Optional[str]:
    """Reason to block a ``git push`` with these arguments, or None."""
    positional: List[str] = []
    deleting = tags = skip = after_dashes = False
    for raw in args:
        arg = raw if after_dashes else _push_option(raw)
        if skip:
            skip = False
        elif after_dashes or not arg.startswith("-"):
            positional.append(arg)
        elif arg == "--":
            after_dashes = True
        elif arg in ("--all", "--mirror", "--branches"):
            return f"«git push {raw}» würde auch «{PROTECTED_BRANCH}» pushen"
        elif arg == "--no-verify":
            return "«git push --no-verify» umgeht den Git-Hook vor dem Push"
        elif arg in ("-d", "--delete"):
            deleting = True
        elif arg == "--tags":
            tags = True
        elif arg in PUSH_LONG_OPTIONS_WITH_VALUE or arg == "-o":
            skip = True
        elif re.fullmatch(r"-[ufnvqd46]+o?", arg):  # combined short options, e.g. -fd
            deleting = deleting or "d" in arg
            skip = arg.endswith("o")
    if dynamic_tail:
        return "Push mit berechneten Argumenten (Klammern): Ziel nicht prüfbar"
    for word in positional:  # a variable can also stand for "origin main"
        if is_dynamic(word):
            return (
                f"Argument des Pushes «{word}» enthält eine Variable, einen Platzhalter oder einen "
                "Ausdruck: nicht prüfbar. Remote und Zweig ausschreiben"
            )
    refspecs = positional[1:]
    config = _git_config(git_cwd, state, ctx)
    mirrors = [k for k, v in config.items() if re.fullmatch(r"remote\..+\.mirror", k) and v]
    if any(
        values[-1].lower() in ("true", "yes", "on", "1") for k in mirrors for values in [config[k]]
    ):
        return (
            "Eine Remote ist als Spiegel eingestellt (remote.*.mirror): jeder Push spiegelt alles"
        )
    mapping = next(
        (
            value
            for key, values in config.items()
            if re.fullmatch(r"remote\..+\.push", key)
            for value in values
            if _refspec_reaches_main(value)
        ),
        None,
    )
    branch = _branch_of(state, ctx, git_cwd)
    known = branch is not None and branch != UNKNOWN
    default = (config.get("push.default") or ["simple"])[-1].lower()

    if not refspecs:
        if tags:
            return None
        if mapping:
            return f"Push-Konfiguration «{mapping}» führt auf «{PROTECTED_BRANCH}»"
        if default == "nothing":
            return None
        if default == "matching":
            return f"«push.default=matching» würde auch «{PROTECTED_BRANCH}» pushen"
        if not known:
            return "Push ohne Ziel, und der aktuelle Zweig ist nicht bestimmbar"
        if is_main(branch):
            return f"Push ohne Ziel, während «{PROTECTED_BRANCH}» ausgecheckt ist"
        if default in ("upstream", "tracking"):
            upstream = (config.get(f"branch.{(branch or '').lower()}.merge") or [""])[-1]
            if not upstream or is_main_ref(upstream):
                return f"«push.default={default}»: Ziel ist «{upstream or 'unbekannt'}»"
        return None

    for refspec in refspecs:
        spec = refspec.lstrip("+")
        if spec in ("", ":"):
            return f"«git push … :» pusht alle gleichnamigen Zweige, auch «{PROTECTED_BRANCH}»"
        if deleting:
            destination = spec
        elif ":" in spec:
            source, _, destination = spec.partition(":")
            destination = destination or source
        else:
            if mapping:
                return f"Push-Konfiguration «{mapping}» führt auf «{PROTECTED_BRANCH}»"
            destination = spec
            if default in ("upstream", "tracking"):
                local = branch if spec.upper() in ("HEAD", "@") else spec
                upstream = (config.get(f"branch.{(local or '').lower()}.merge") or [""])[-1]
                if is_main_ref(upstream):
                    return f"«push.default={default}» schickt «{spec}» nach «{upstream}»"
        if destination.upper() in ("HEAD", "@"):
            if not known:
                return "Ziel ist HEAD, und der aktuelle Zweig ist nicht bestimmbar"
            destination = branch or ""
        if is_main_ref(destination):
            return f"Push auf «{PROTECTED_BRANCH}» ({refspec})"
    return None


def _refspec_reaches_main(refspec: str) -> bool:
    spec = refspec.strip().lstrip("+")
    if spec in ("", ":"):
        return True
    destination = spec.rsplit(":", 1)[1] if ":" in spec else spec
    return "*" in destination or is_main_ref(destination)


# --------------------------------------------------------------------------------------
# GitHub CLI and other HTTP clients
# --------------------------------------------------------------------------------------


def _check_gh(
    words: List[str], state: dict, ctx: Context, depth: int, dynamic_tail: bool = False
) -> Optional[str]:
    """Reason to block a ``gh …`` command, or None."""
    names: List[str] = []
    skip = False
    for word in words[1:]:
        if skip:
            skip = False
        elif word in ("-R", "--repo", "--hostname"):
            skip = True
        elif not word.startswith("-"):
            names.append(word)
    if not names:
        return "«gh» mit berechneten Argumenten: nicht prüfbar" if dynamic_tail else None
    top = names[0].lower()
    second = names[1].lower() if len(names) > 1 else ""
    if is_dynamic(names[0]):
        return f"gh-Befehl «{names[0]}» ist eine Variable oder ein Ausdruck: nicht prüfbar"
    helping = "--help" in words or "-h" in words
    if top == "pr" and (second == "merge" or (dynamic_tail and not second)) and not helping:
        return "«gh pr merge». Zusammenführen machen nur Menschen"
    if top == "api":
        return _check_gh_api(words[words.index(names[0]) + 1 :], state)
    remote_sync = len(names) > 2 or any(w.startswith(("--source", "--force")) for w in words)
    if top == "repo" and second == "sync" and remote_sync and not helping:
        return "«gh repo sync» mit Ziel-Repo kann einen Zweig auf GitHub überschreiben, auch «main»"
    if top == "repo" and second == "edit":
        for word in words:
            if word.startswith(("--default-branch", "--enable-auto-merge")):
                return f"«gh repo edit {word}» ändert den Hauptzweig oder das Zusammenführen"
    if top == "alias" and second in ("set", "import"):
        if second == "import":
            return "«gh alias import»: Inhalt nicht prüfbar"
        if len(names) >= 4:
            expansion = names[3]
            shell = expansion.startswith("!") or any(w in ("-s", "--shell") for w in words)
            reason = _check_gh_expansion(expansion, shell, [], state, ctx, depth)
            return f"gh-Alias «{names[2]}»: {reason}" if reason else None
    if top not in GH_COMMANDS:
        expansion = ctx.gh_alias(top)
        if expansion:
            rest = words[words.index(names[0]) + 1 :]
            reason = _check_gh_expansion(
                expansion, expansion.startswith("!"), rest, state, ctx, depth
            )
            return f"gh-Alias «{top}» = «{expansion}»: {reason}" if reason else None
    return None


def _check_gh_expansion(
    expansion: str, shell: bool, rest: List[str], state: dict, ctx: Context, depth: int
) -> Optional[str]:
    if depth >= MAX_DEPTH:
        return "gh-Alias zu tief verschachtelt, nicht prüfbar"
    line = expansion.lstrip("!") + " " + " ".join(shlex.quote(a) for a in rest)
    if not shell:
        line = "gh " + line
    return _check_line(line, state["cwd"], ctx, "posix", depth + 1)


def _check_gh_api(args: List[str], state: dict) -> Optional[str]:
    """``gh api``: block calls that merge or change main, branches, files or settings."""
    method = ""
    values: List[str] = []
    files: List[str] = []
    endpoint: Optional[str] = None
    index = 0
    while index < len(args):
        arg = args[index]
        value = args[index + 1] if index + 1 < len(args) else ""
        if arg in ("-X", "--method"):
            method = value
            index += 2
            continue
        if arg.startswith("--method=") or (arg.startswith("-X") and len(arg) > 2):
            method = arg.split("=", 1)[1] if arg.startswith("--") else arg[2:]
        elif arg in ("-f", "-F", "--field", "--raw-field"):
            values.append(value)
            if arg in ("-F", "--field") and "=@" in value:
                files.append(value.split("=@", 1)[1])
            index += 2
            continue
        elif arg.startswith(("--field=", "--raw-field=")) or re.match(r"^-[fF].", arg):
            text = arg.split("=", 1)[1] if arg.startswith("--") else arg[2:]
            values.append(text)
            if "=@" in text and not arg.startswith(("-f", "--raw")):
                files.append(text.split("=@", 1)[1])
        elif arg == "--input" or arg.startswith("--input="):
            files.append(arg.split("=", 1)[1] if "=" in arg else value)
            index += 1 if "=" in arg else 2
            continue
        elif arg in GH_API_VALUE_FLAGS:
            index += 2
            continue
        elif not arg.startswith("-") and endpoint is None:
            endpoint = arg
        index += 1

    write = method.upper() in WRITE_METHODS or (not method and (bool(values) or bool(files)))
    if endpoint is None:
        return "«gh api» ohne lesbaren Pfad: nicht prüfbar" if write else None
    path = re.sub(r"^https?://[^/]+/", "", endpoint).lstrip("/").split("?")[0].lower()
    text = " ".join([endpoint, *values, *(_read_text(f, state) or "" for f in files)])
    if is_dynamic(endpoint.replace("{owner}", "").replace("{repo}", "")) and write:
        return f"«gh api {endpoint}» schreibt auf einen berechneten Pfad: nicht prüfbar"
    unreadable = any(f != "-" and _read_text(f, state) is None for f in files) or "-" in files
    if unreadable and (write or path.startswith("graphql")):
        return "«gh api» liest den Inhalt aus einer Datei, die sich nicht lesen lässt"
    if path.startswith("graphql"):
        if MUTATION_RE.search(text):
            return "GraphQL-Mutation, die zusammenführt oder Zweige ändert"
        return None
    if not write:
        return None
    if re.search(r"(^|/)pulls/[^/]+/merge/?$", path):
        return "Pull Request über «gh api» zusammenführen. Das machen nur Menschen"
    if re.search(r"(^|/)merges/?$", path) or "merge-upstream" in path:
        return "Zweig über «gh api» zusammenführen. Das machen nur Menschen"
    if re.search(r"(^|/)git/refs\b", path):
        return "«gh api» ändert Zweige oder Tags (git/refs). Pushen geht nur über Zweige"
    if re.search(r"(^|/)contents(/|$)", path):
        return "«gh api» schreibt Dateien direkt in einen Zweig (contents)"
    if re.search(r"(^|/)(branches|rulesets|protection)(/|$)", path):
        return "«gh api» ändert Zweige, Schutzregeln oder Rulesets"
    if re.fullmatch(r"repos/[^/]+/[^/]+/?", path):
        return "«gh api» ändert die Einstellungen des Repos"
    return None


def _read_text(name: str, state: dict) -> Optional[str]:
    full = name if os.path.isabs(name) else _join(state["cwd"], name)
    if not full:
        return None
    virtual = state["files"].get(os.path.normcase(full))
    if virtual is not None:
        return virtual
    try:
        with open(full, "rb") as handle:
            return handle.read(MAX_SCRIPT_BYTES).decode("utf-8", "replace")
    except OSError:
        return None


def _check_http(words: List[str]) -> Optional[str]:
    """curl, wget, Invoke-WebRequest …: no writing requests to GitHub."""
    program = program_name(words[0])
    args = words[1:]
    lower = [a.lower() for a in args]
    write = any(a in ("put", "post", "patch", "delete") for a in lower)
    write = write or any(
        re.fullmatch(r"(-\w*x|--request=?|-method:?|--method=?)(put|post|patch|delete)", a)
        for a in lower
    )
    if program == "curl":  # case matters: -F (form) and -T (upload), but -f (fail)
        write = write or any(
            a.startswith(("--data", "--json", "--form", "--upload-file"))
            or re.fullmatch(r"-[a-zA-Z]*[dFT]\S*", a) is not None
            for a in args
        )
    elif program in ("wget", "wget2"):
        write = write or any(a.startswith(("--post-", "--body-", "--method")) for a in lower)
    elif program in ("http", "https", "xh", "xhs", "httpie"):
        write = write or any(
            re.match(r"^[^-][^=:]*(:=|=)", a) and "==" not in a for a in args if "://" not in a
        )
    else:
        write = write or any(
            a in ("-body", "-infile", "-form") or a.startswith(("-body:", "-infile:"))
            for a in lower
        )
    if not write:
        return None
    if any("github.com" in a or "githubusercontent.com" in a for a in lower):
        return f"Schreibender Zugriff auf GitHub mit «{words[0]}». Nur «gh» ist erlaubt"
    if not any(re.match(r"^([a-z][a-z0-9+.-]*://)?[\w.-]+(\.\w+|:\d+)(/|$)", a) for a in lower):
        return f"Schreibender Zugriff mit «{words[0]}» auf eine berechnete Adresse: nicht prüfbar"
    return None


# --------------------------------------------------------------------------------------
# Programs that run other commands
# --------------------------------------------------------------------------------------


def _check_start(
    words: List[str], state: dict, ctx: Context, mode: str, depth: int
) -> Optional[str]:
    """``Start-Process git -ArgumentList 'push','origin','main'`` and friends."""
    parts: List[str] = []
    for word in words[1:]:
        for token in re.split(r"[\s,]+", word):
            token = token.strip("'\"@(){}")
            if token and not PS_START_PARAMETERS.match(token):
                parts.append(token)
    if not parts or not (
        _is_runner(program_name(parts[0])) or program_name(parts[0]) in ("git", "gh")
    ):
        return None  # opens a document or a folder
    return _check_line(" ".join(parts), state["cwd"], ctx, mode, depth + 1)


def _check_xargs(words: List[str]) -> Optional[str]:
    program = next((program_name(w) for w in words[1:] if not w.startswith("-")), "")
    tokens = [t.lower() for t in _flat_tokens(words[1:])]
    runs_git = program in ("git", "gh") or _is_runner(program)
    if runs_git and any(t in ("push", "merge", "api", "-c", "-e") for t in tokens):
        return f"«{words[0]}» holt Argumente aus der Eingabe: Ziel nicht prüfbar"
    return None


def _check_eval(
    words: List[str], state: dict, ctx: Context, mode: str, depth: int, dynamic_tail: bool
) -> Optional[str]:
    """``eval`` and ``Invoke-Expression``: the argument is code."""
    args = words[1:]
    if dynamic_tail or any(is_dynamic(a) for a in args):
        return f"«{words[0]}» mit Variable oder Ausdruck: nicht prüfbar"
    if not args:
        return None
    return _check_line(" ".join(args), state["cwd"], ctx, mode, depth + 1)


def _check_runner(words: List[str], state: dict, ctx: Context, depth: int) -> Optional[str]:
    """Shells and interpreters: encoded commands, inline code and script files."""
    program = program_name(words[0])
    args = words[1:]
    script: Optional[str] = None
    if program in POWERSHELLS:
        for index, arg in enumerate(args):
            option = re.sub(r"^(--|-|/)", "", arg).lower()
            if arg[:1] in ("-", "/") and ENCODED_OPTION_RE.match(option):
                if index + 1 >= len(args):
                    return "«-EncodedCommand» ohne Inhalt: nicht prüfbar"
                decoded = _decode_powershell(args[index + 1])
                if decoded is None:
                    return "«-EncodedCommand» nicht lesbar: nicht prüfbar"
                reason = _check_line(decoded, state["cwd"], ctx, "powershell", depth + 1)
                reason = reason or _scan_code(decoded)
                if reason:
                    return f"In «-EncodedCommand»: {reason}"
        script = _powershell_script(program, args)
    elif program in SHELLS:
        script = _first_positional(args, {"-o", "-O", "--rcfile", "--init-file"}, r"^-\w*c\w*$")
    elif program in SCRIPT_RUNNERS:
        if "run" in args:
            candidate = _first_positional(args[args.index("run") + 1 :], {"--with", "-p"}, None)
            if candidate and re.search(r"\.(py|pyw|sh|ps1)$", candidate, re.IGNORECASE):
                script = candidate
    elif INTERPRETER_RE.match(program):
        values, code = INTERPRETER_OPTIONS[_family(program)]
        for index, arg in enumerate(args[:-1]):
            if re.match(code, arg) and not re.match(r"^-[a-zA-Z]*m$", arg):
                reason = _scan_code(args[index + 1])
                if reason:
                    return reason
        script = _first_positional(args, values, code)
    if script is None or script == "-":
        return None
    return _check_script(script, state, ctx, depth, must_exist=True)


PS_VALUE_OPTIONS = {
    "executionpolicy", "ex", "ep", "workingdirectory", "wd", "configurationname", "config",
    "outputformat", "of", "o", "inputformat", "if", "in", "windowstyle", "w", "settingsfile",
    "psconsolefile", "version", "v", "custompipename", "configurationfile",
}  # fmt: skip


def _powershell_script(program: str, args: List[str]) -> Optional[str]:
    """The script file of ``pwsh x.ps1`` or ``powershell -File x.ps1``, if any."""
    skip = False
    for index, arg in enumerate(args):
        if skip:
            skip = False
            continue
        if arg[:1] in ("-", "/"):
            option = re.sub(r"^(--|-|/)", "", arg).lower()
            if option in ("file", "f"):
                return args[index + 1] if index + 1 < len(args) else None
            if re.fullmatch(r"c(o(m(m(a(n(d)?)?)?)?)?)?|cwa|commandwithargs", option):
                return None  # -Command: checked as text
            if ENCODED_OPTION_RE.match(option):
                return None
            skip = option in PS_VALUE_OPTIONS
            continue
        return arg if program == "pwsh" else None  # pwsh runs a file by default
    return None


def _first_positional(
    args: List[str], options_with_value: Set[str], stop: Optional[str]
) -> Optional[str]:
    """First argument that is not an option; None if ``stop`` matches an option first."""
    skip = False
    for arg in args:
        if skip:
            skip = False
            continue
        if stop and re.match(stop, arg):
            return None
        if arg in options_with_value or arg.lower() in options_with_value:
            skip = True
        elif not arg.startswith("-"):
            return arg
    return None


def _decode_powershell(value: str) -> Optional[str]:
    try:
        return base64.b64decode(value, validate=True).decode("utf-16-le")
    except (binascii.Error, ValueError, UnicodeDecodeError):
        return None


def _check_script(
    path: str, state: dict, ctx: Context, depth: int, must_exist: bool
) -> Optional[str]:
    """Read a script that is about to run and check its content."""
    if is_dynamic(path):
        home = re.fullmatch(r"\$(HOME|\{HOME\}|env:USERPROFILE)([\\/].*)", path)
        if not home:
            return f"Skriptpfad «{path}» ist eine Variable oder ein Ausdruck: nicht prüfbar"
        path = "~" + home.group(2)
    full = path if os.path.isabs(path) else _join(state["cwd"], path)
    if full and (os.path.normcase(os.path.realpath(full)) == HOOK_FILE or is_protected_path(full)):
        return None  # the guard's own scripts: only humans change them
    text = _read_text(path, state) if full else None
    if text is None:
        if must_exist and state["primary"]:
            return f"Skript «{path}» nicht gefunden: Inhalt nicht prüfbar"
        return None
    if "\0" in text[:4096]:
        return None  # a binary program, not a script
    shell_like = SHELL_SCRIPT.search(path) or re.match(r"#![^\n]*\b(ba|z|da|k)?sh\b", text)
    reason = None
    if shell_like:
        mode = "powershell" if re.search(r"\.(ps1|psm1|bat|cmd)$", path, re.I) else "posix"
        reason = _check_line(text, state["cwd"], ctx, mode, depth + 1)
    reason = reason or _scan_code(text)
    return f"Skript «{path}»: {reason}" if reason else None


def _reads_code_from_stdin(command: Command) -> bool:
    """A shell, interpreter or ``Invoke-Expression`` that reads its program from a pipe."""
    if not command.piped_in:
        return False
    _, _, words = _strip_prefix(command.words)
    for index, word in enumerate(words):
        if _exec_position(words, index) and _reads_stdin(program_name(word), words[index + 1 :]):
            return True
    return False


def _reads_stdin(program: str, args: List[str]) -> bool:
    if program in ("iex", "invoke-expression", "eval"):
        return not args
    if not (program in SHELLS or program in POWERSHELLS or INTERPRETER_RE.match(program)):
        return False
    lowered = [a.lower() for a in args]
    if any(a in ("--version", "-v", "--help", "-h", "-version", "-?") for a in lowered):
        return False
    if any(a in ("-", "-s", "/dev/stdin") for a in args):
        return True
    if program in POWERSHELLS and ("-command" in lowered or "-c" in lowered):
        position = lowered.index("-command") if "-command" in lowered else lowered.index("-c")
        return position + 1 >= len(args) or args[position + 1] == "-"
    return all(a.startswith("-") for a in args)


def _scan_files_fed_to_shell(
    commands: List[Command], cwd: Optional[str], ctx: Context, depth: int
) -> Optional[str]:
    """``cat x.sh | bash``, ``Get-Content x.ps1 | iex``: check the files that are read."""
    state = _new_state(cwd, False)
    for command in commands:
        for word in command.words[1:]:
            full = _join(cwd, word)
            if full and os.path.isfile(full):
                reason = _check_script(word, state, ctx, depth, must_exist=True)
                if reason:
                    return reason
    return None


def _scan_code(text: str) -> Optional[str]:
    """Coarse search in program code (Python, JavaScript …) for pushes and merges."""
    for pattern, reason in CODE_PATTERNS:
        if pattern.search(text):
            return reason
    return None


# --------------------------------------------------------------------------------------
# MCP tools
# --------------------------------------------------------------------------------------

GIT_SERVER_RE = re.compile(r"git|gh\b|gitlab|gitea|bitbucket", re.IGNORECASE)
MCP_WRITE_ACTION = re.compile(
    r"^(github_|git_|gh_)?(push|commit)(_|$)|(^|_)(create_or_update|create|update|delete|put|write|"
    r"rename|set)_(\w+_)?(file|files|commit|commits|ref|refs|branch|branches|content|contents)$"
)
MCP_COMMAND_KEYS = {
    "command", "cmd", "commandline", "command_line", "shell_command", "args", "argv",
}  # fmt: skip
MCP_INPUT_KEYS = {"input", "keys", "stdin", "text"}
MCP_CODE_KEYS = {"code", "text", "expression", "javascript", "js", "script", "source", "function"}
MCP_CODE_TOOL_RE = re.compile(
    r"(^|_)(javascript|js|evaluate|execute|exec|eval|run_code|script|repl)(_|$)"
)
MCP_PROCESS_RE = re.compile(r"(^|_)(process|terminal|shell|exec|console|run_command|interact)(_|$)")
MCP_MERGE_WORDS = re.compile(r"merge|zusammenf", re.IGNORECASE)


def _action_name(tool_name: str) -> Tuple[str, str]:
    """(server, action) in snake case: ``mcp__gh__createOrUpdateFile`` → ``create_or_update_file``.

    Camel case and hyphens become underscores, so the rules below see one spelling.
    """
    parts = tool_name.split("__")
    server = parts[1] if len(parts) > 2 else ""
    action = parts[-1]
    action = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", "_", action).replace("-", "_").lower()
    return server.lower(), action


def _items(value: object, key: str = "", depth: int = 0) -> Iterator[Tuple[str, object]]:
    """(key, value) pairs of a JSON value, depth-limited (lists keep their parent key)."""
    stack = [(key, value, depth)]
    while stack:
        current_key, current, level = stack.pop()
        if level > 40:
            continue
        if isinstance(current, dict):
            for child_key, child in current.items():
                stack.append((str(child_key), child, level + 1))
        elif isinstance(current, list):
            if current and all(isinstance(c, str) for c in current):
                yield current_key, current
            for child in current:
                stack.append((current_key, child, level + 1))
        else:
            yield current_key, current


def check_mcp(
    tool_name: str,
    tool_input: object,
    cwd: Optional[str],
    lookup: BranchLookup = current_branch,
    config: ConfigLookup = git_config,
    aliases: AliasLookup = gh_aliases,
) -> Optional[str]:
    """Reason to block an MCP tool call, or None."""
    server, action = _action_name(tool_name)
    items = list(_items(tool_input))
    strings = [(k, v) for k, v in items if isinstance(v, str)]
    lowered = {k.lower(): v for k, v in items}
    git_server = bool(GIT_SERVER_RE.search(server)) or server in ("ccd_pr",)
    merging = "merge" in action and (
        git_server or re.search(r"pull|(^|_)pr(_|$)|branch|auto", action)
    )
    switching_off = "auto_merge" in action and lowered.get("enabled") is False
    if merging and not switching_off:
        return f"Werkzeug «{tool_name}» führt zusammen oder schaltet Auto-Merge ein"
    if "move_to_cloud" in action or ("push" in action and not git_server):
        branch = lookup(cwd) if cwd else None
        if branch is None or is_main(branch):
            return f"«{tool_name}» würde den aktuellen Zweig pushen, der «main» ist oder unbekannt"
    if git_server and MCP_WRITE_ACTION.search(action) and "pull_request" not in action:
        refs = [v for k, v in strings if k.lower() in ("branch", "ref")]
        if not refs:
            return f"«{tool_name}» schreibt ohne ausdrücklichen Zweig (Standard ist main)"
        if any(is_main_ref(v) for v in refs):
            return f"«{tool_name}» schreibt auf «{PROTECTED_BRANCH}»"
        if any(re.match(r"^\.github/workflows/", v) for k, v in strings if k.lower() == "path"):
            return f"«{tool_name}» ändert einen Workflow; das geht nur über einen Pull Request"
    if git_server and any(
        k.lower() in ("default_branch", "allow_auto_merge", "enable_auto_merge") for k, _ in items
    ):
        return f"«{tool_name}» ändert den Hauptzweig oder das Zusammenführen"
    summary = str(lowered.get("action_summary", ""))
    if summary and MCP_MERGE_WORDS.search(summary):
        return f"«{tool_name}»: Klick zum Zusammenführen machen nur Menschen"
    writes = re.search(
        r"write|edit|create|delete|remove|move|rename|update|put|patch|copy|upload|push|commit",
        action,
    )
    path_keys = re.compile(r"path|file|dir|dest|target|source|uri|location", re.IGNORECASE)
    touched = next((v for k, v in strings if path_keys.search(k) and is_protected_path(v)), None)
    if writes and touched:  # only path fields count: a plan or a note may name the hook
        return f"«{tool_name}» ändert «{touched}», den Schutz von main. Das machen nur Menschen"
    tool_cwd = lowered.get("cwd") if isinstance(lowered.get("cwd"), str) else None
    unknown_tab = "tab_id" in lowered and tool_cwd is None  # a terminal tab, directory unknown
    cwd = None if unknown_tab else tool_cwd or cwd
    process = bool(MCP_PROCESS_RE.search(action))
    nested_code = any(
        isinstance(v, str) and re.search(r"javascript|exec|eval|run_code|script", v, re.I)
        for k, v in items
        if k.lower() == "name"
    )
    for key, value in items:
        low = key.lower()
        if low in MCP_COMMAND_KEYS or (process and low in MCP_INPUT_KEYS):
            line = value if isinstance(value, str) else " ".join(map(shlex.quote, value))  # type: ignore[arg-type]
            if isinstance(line, str):
                reason = find_violation(line, cwd, lookup, config, aliases)
                if reason:
                    return reason
        is_code = low in MCP_CODE_KEYS and (MCP_CODE_TOOL_RE.search(action) or nested_code)
        sends = re.search(r"fetch|request|http|api|graphql|call|post|put|send", action)
        request = (
            git_server
            or is_code
            or process
            or (sends and low in ("query", "body", "data", "payload", "url"))
        )
        if (
            request
            and isinstance(value, str)
            and (MUTATION_RE.search(value) or _strong_merge_path(value))
        ):  # notes and documents may mention these words; requests and code may not
            return f"«{tool_name}»: GraphQL-Mutation oder API-Pfad, der zusammenführt"
        if is_code and isinstance(value, str):
            reason = _scan_code(value)
            if (
                not reason
                and re.search(r"merge", value, re.I)
                and re.search(r"click|submit|dispatchEvent|requestSubmit", value)
            ):
                reason = "Klick auf «Merge» in einer Webseite"
            if reason:
                return reason
    return None


def _strong_merge_path(value: str) -> bool:
    return bool(
        re.search(r"pulls?/[^/\s'\"]+/merge\b|/merges\b|merge-upstream", value, re.I)
        and re.search(r"\b(put|post)\b|PutAsync|PostAsync", value, re.I)
    )


# --------------------------------------------------------------------------------------
# Entry point
# --------------------------------------------------------------------------------------


def decide(data: object) -> Optional[str]:
    """Reason to block the tool call described by the hook input, or None."""
    if not isinstance(data, dict):
        return "Eingabe ist kein JSON-Objekt, vorsichtshalber blockiert"
    tool = str(data.get("tool_name") or "")
    tool_input = data.get("tool_input") or {}
    cwd = str(data.get("cwd") or os.getcwd())
    if tool.startswith("mcp__"):
        return check_mcp(tool, tool_input, cwd)
    if not isinstance(tool_input, dict):
        return "Eingabe des Werkzeugs nicht lesbar, vorsichtshalber blockiert"
    if tool in FILE_TOOLS:
        path = tool_input.get("file_path") or tool_input.get("notebook_path")
        if not isinstance(path, str):
            return f"«{tool}» ohne lesbaren Dateipfad, vorsichtshalber blockiert"
        if is_protected_path(path):
            return f"«{tool}» ändert «{path}», den Schutz von main. Das machen nur Menschen"
        return None
    command = tool_input.get("command")
    if not isinstance(command, str):
        if tool == "Monitor" and "ws" in tool_input:
            return None  # a WebSocket monitor runs no command
        return f"«{tool}» ohne lesbaren Befehl, vorsichtshalber blockiert"
    if len(command) > MAX_COMMAND_LENGTH:
        return f"Befehlszeile länger als {MAX_COMMAND_LENGTH} Zeichen: nicht prüfbar"
    shell = "powershell" if tool == "PowerShell" else "bash"
    return find_violation(command, cwd, shell=shell)


FILE_TOOLS = {"Edit", "Write", "MultiEdit", "NotebookEdit"}


def _watchdog() -> None:
    """Block before Claude Code's own timeout, with a reason Claude can read."""
    print(
        "Blockiert (.claude/hooks/guard_git.py): Prüfung dauert zu lange, vorsichtshalber "
        "blockiert. Den Befehl einfacher und kürzer schreiben.",
        file=sys.stderr,
    )
    sys.stderr.flush()
    os._exit(2)


def main() -> int:
    """Read the hook input from stdin and decide. Any failure blocks (exit code 2)."""
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")  # umlauts on Windows
    timer = threading.Timer(WATCHDOG_SECONDS, _watchdog)
    timer.daemon = True
    timer.start()
    try:
        data = json.loads(sys.stdin.buffer.read().decode("utf-8", errors="replace"))
        reason = decide(data)
    except ValueError:
        reason = "Eingabe ist kein JSON, Befehl vorsichtshalber blockiert"
    except BaseException as error:  # a bug or a recursion limit must not open the gate
        reason = f"interner Fehler im Hook ({type(error).__name__}), vorsichtshalber blockiert"
    if reason:
        print(
            f"Blockiert (.claude/hooks/guard_git.py): {reason}. "
            "Auf «main» pushen und Pull Requests zusammenführen dürfen nur Menschen. "
            "Arbeite auf einem eigenen Zweig und öffne einen Pull Request. "
            "Ist der Befehl harmlos, schreibe ihn einfacher (ohne Variablen und Umwege).",
            file=sys.stderr,
        )
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
