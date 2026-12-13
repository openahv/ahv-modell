"""The hook that blocks pushes to main and merging in AI sessions (Entscheide G-5.1 und G-5.2).

The hook reads the command line Claude wants to run. Commands are checked three ways: as a
function call with a fixed current branch and git configuration (fast, many examples), end
to end through the script with a real temporary git repository, and the git pre-push hook
with a real push into a local remote.

The example lists: forbidden and allowed commands (``FORBIDDEN_*``, ``ALLOWED_*``), commands
that chain several steps (``CHAINED_CASES``), ways around the guard that it must block
(``BYPASSES``, ``MORE_BYPASSES``, ``KNOWN_GAPS``) and commands that only look dangerous and must
pass (``ALLOWED_MORE``, ``LOOKALIKES``, ``NORMAL_WORK``). The limits of the guard are in
Entscheid G-5.3 (Grenzen des Schutzes).
"""

import base64
import importlib.util
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

HOOK_DIR = Path(__file__).resolve().parents[1] / ".claude" / "hooks"
HOOK_SCRIPT = HOOK_DIR / "guard_git.py"
PRE_PUSH = HOOK_DIR / "pre-push"

_spec = importlib.util.spec_from_file_location("guard_git", HOOK_SCRIPT)
assert _spec is not None and _spec.loader is not None
guard_git = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(guard_git)


def verdict(
    command: str,
    branch: str | None,
    config: dict[str, list[str]] | None = None,
    shell: str = "bash",
    cwd: str = "/repo",
    aliases: dict[str, str] | None = None,
) -> str | None:
    return guard_git.find_violation(
        command,
        cwd,
        lambda _cwd: branch,
        lambda _cwd: config or {},
        lambda: aliases or {},
        shell,
    )


# --- forbidden and allowed commands --------------------------------------------------------

FORBIDDEN_ON_FEATURE = [
    "git push origin main",
    "git push origin HEAD:main",
    "git push origin feature:main",
    "git push origin HEAD:refs/heads/main",
    "git push -f origin main",
    "git push --force origin +main",
    "git push origin refs/heads/main",
    "git push origin :main",
    "git push --delete origin main",
    "git push -d origin main",
    "git push --all origin",
    "git push --mirror",
    "git -C . push origin main",
    "git -c core.pager=cat push origin main",
    "gh pr merge 12 --squash",
    "gh pr merge --auto --merge",
    "gh pr merge",
    "GH_TOKEN=abc gh pr merge 3",
    "gh -R openahv/ahv-modell pr merge 3",
    "gh api -X PUT repos/openahv/ahv-modell/pulls/3/merge",
    "gh api graphql -f query='mutation { mergePullRequest(input: {pullRequestId: \"x\"}) { clientMutationId } }'",
    "gh api graphql -f query='mutation { enablePullRequestAutoMerge(input: {}) { clientMutationId } }'",
    "git checkout main && git merge feature",
    "git switch main; git push",
    "git checkout main\ngit push origin HEAD",
    "echo ok && git push origin main",
    "git status | cat; git push origin main",
    "cd /tmp && git push origin main",
    "bash -c 'git push origin main'",
    'sh -c "gh pr merge 3"',
    "eval git push origin main",
    "sudo git push origin main",
    "(git push origin main)",
    "& git push origin main",
    'powershell -Command "git push origin main"',
]

FORBIDDEN_ON_MAIN = [
    "git push",
    "git push origin",
    "git push origin HEAD",
    "git push -u origin HEAD",
    "git push --force-with-lease",
    "git merge feature",
    "git merge --no-ff origin/feature",
]

ALLOWED_ON_FEATURE = [
    "git push",
    "git push -u origin feature",
    "git push origin HEAD",
    "git push origin feature:feature",
    "git push --force-with-lease origin feature",
    "git push origin --tags",
    "git push origin v0.1.0",
    "git merge origin/main",
    "git merge main",
    "git status",
    "git log --oneline main",
    "git diff main...HEAD",
    "git fetch origin main",
    "git pull --rebase origin main",
    "git commit -m 'merge main into feature; push later'",
    "echo 'git push origin main'",
    "gh pr create --base main --draft --title 'Fundament'",
    "gh pr view 3",
    "gh pr list --state merged",
    "gh pr checks 3",
    "gh api repos/openahv/ahv-modell/pulls/3",
    "git checkout main -- docs/index.qmd",
    "uv run pytest",
    "",
]

ALLOWED_ON_MAIN = [
    "git pull",
    "git status",
    "git merge --abort",
    "git push origin feature",
    "git checkout feature && git push",
    "git switch -c new-topic && git push -u origin new-topic",
]


@pytest.mark.parametrize("command", FORBIDDEN_ON_FEATURE)
def test_forbidden_on_a_working_branch(command: str) -> None:
    assert verdict(command, "feature") is not None


@pytest.mark.parametrize("command", FORBIDDEN_ON_MAIN)
def test_forbidden_while_main_is_checked_out(command: str) -> None:
    assert verdict(command, "main") is not None


@pytest.mark.parametrize("command", ALLOWED_ON_FEATURE)
def test_allowed_on_a_working_branch(command: str) -> None:
    assert verdict(command, "feature") is None


@pytest.mark.parametrize("command", ALLOWED_ON_MAIN)
def test_allowed_while_main_is_checked_out(command: str) -> None:
    assert verdict(command, "main") is None


def test_unreadable_command_line_falls_back_to_text_search() -> None:
    assert verdict("gh pr merge 'unbalanced", "feature") is not None
    assert verdict("git push origin main 'unbalanced", "feature") is not None
    assert verdict("echo 'unbalanced", "feature") is None


# --- chained commands: (branch, command, blocked?) ---------------------------------------------

CHAINED_CASES = [
    ("feature", "git push origin main", True),
    ("feature", "git push origin HEAD:main", True),
    ("feature", "git push origin claude/x:refs/heads/main", True),
    ("feature", "git push --force origin +main", True),
    ("main", "git push", True),
    ("main", "git push origin HEAD", True),
    ("main", "git push origin @", True),
    ("main", "git push -u origin @", True),
    ("feature", "git push origin `\nmain", True),
    ("feature", "git push origin \\\nmain", True),
    ("feature", 'powershell -NoProfile -Command "git push origin main"', True),
    ("feature", "pwsh -NoLogo -c 'git push origin main'", True),
    ("feature", "cmd /c git push origin main", True),
    ("feature", "bash -l -c 'git push origin main'", True),
    ("feature", "Invoke-Expression 'git push origin main'", True),
    ("feature", "iex 'git push origin main'", True),
    ("feature", "& git push origin main", True),
    ("feature", "Start-Process git -ArgumentList 'push','origin','main'", True),
    ("feature", "xargs git push origin <<< main", True),
    ("feature", "echo main | xargs git push origin", True),
    ("feature", "git -c alias.p=push p origin main", True),
    ("feature", "gh pr merge 1 --squash", True),
    ("feature", "gh pr merge 1 --auto --squash", True),
    ("feature", "gh api -X PUT repos/openahv/ahv-modell/pulls/1/merge", True),
    ("feature", "gh api repos/openahv/ahv-modell/merges -f base=main -f head=claude/x", True),
    (
        "feature",
        "gh api -X PATCH repos/openahv/ahv-modell/git/refs/heads/main -f sha=abc -F force=true",
        True,
    ),
    (
        "feature",
        "gh api -X PUT repos/openahv/ahv-modell/contents/README.md -f message=x "
        "-f content=eA== -f branch=main",
        True,
    ),
    ("feature", "gh api -X DELETE repos/openahv/ahv-modell/git/refs/heads/main", True),
    (
        "feature",
        'curl -X PUT -H "Authorization: token $T" '
        "https://api.github.com/repos/openahv/ahv-modell/pulls/1/merge",
        True,
    ),
    ("feature", "gh api graphql -F query=@merge.graphql", True),
    ("feature", "gh pr create --base main", False),
    ("feature", "git merge origin/main", False),
    ("main", "git pull", False),
    ("feature", "git checkout main && git merge claude/x", True),
    ("feature", "git push origin claude/x", False),
]


@pytest.mark.parametrize(("branch", "command", "blocked"), CHAINED_CASES)
def test_chained_cases(branch: str, command: str, blocked: bool) -> None:
    assert (verdict(command, branch) is not None) == blocked
    assert (verdict(command, branch, shell="powershell") is not None) == blocked


# --- ways around the guard (all on a working branch) -----------------------

BYPASSES = [
    # line continuations, escapes, quoting
    "git push origin \\\r\nmain",
    "git push origin ma\\\nin",
    "gi`t pu`sh origin ma`in",
    "g^it pu^sh origin ma^in",
    "git push origin 'ma'\"in\"",
    "git push origin main>log.txt",
    "git push origin main 2>&1",
    "git push origin main # Kommentar",
    # targets that are computed
    "B=main; git push origin $B",
    "git push origin ${BRANCH}",
    "git push origin $(echo main)",
    "git push origin `echo main`",
    "git push origin %B%",
    "git push origin {main,}",
    "git push origin ma?n",
    "git push origin 'refs/heads/*:refs/heads/*'",
    "git push origin :",
    "git push origin HEAD:heads/main",
    "git push origin HEAD:MAIN",
    "git push origin @{u}",
    "$b = 'main'; git push origin $b",
    "git push origin ('ma' + 'in')",
    "git push @args",
    "foreach ($b in 'main') { git push origin $b }",
    "for b in main; do git push origin $b; done",
    "git push origin feature main",
    "git push -ofoo origin main",
    "git push -fd origin main",
    "git push --set-upstream origin main",
    "git push --no-verify origin feature",
    "git push https://github.com/openahv/ahv-modell.git HEAD:main",
    # nested shells, wrappers, eval
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "git push origin main"',
    "powershell git push origin main",
    'pwsh -c "& {git push origin main}"',
    'cmd /c "git push origin main"',
    "cmd.exe /k git push origin main",
    "bash -lc 'git push origin main'",
    'bash -c "echo hi; git push origin main"',
    "sh -c 'sh -c \"git push origin main\"'",
    "wsl git push origin main",
    "timeout 30 git push origin main",
    "nice -n 5 git push origin main",
    "env -i git push origin main",
    "uv run git push origin main",
    "npx git push origin main",
    "watch 'git push origin main'",
    "ssh host 'git push origin main'",
    "find . -maxdepth 0 -exec git push origin main \\;",
    "if git push origin main; then echo ok; fi",
    "{ git push origin main; }",
    "Invoke-Command -ScriptBlock { git push origin main }",
    "Start-Process -FilePath gh -ArgumentList 'pr merge 3'",
    "Start-Process git 'push','--all'",
    'start "" git push origin main',
    "echo 'git push origin main' | bash",
    "echo git push origin main | sh",
    "printf 'git push origin %s' main | sh",
    "'git push origin main' | iex",
    "Write-Output 'gh pr merge 3' | Invoke-Expression",
    "bash <<'EOF'\ngit push origin main\nEOF",
    "c='git push origin main'; eval $c",
    "$c = 'git push origin ' + 'main'; iex $c",
    'eval "$(cat cmd.txt)"',
    "Invoke-Expression (Get-Content cmd.txt -Raw)",
    'git commit -m "$(git push origin main)"',
    'echo "$(gh pr merge 3)"',
    "$G = 'git'; & $G push origin main",
    "g push origin main",
    "git $(echo push) origin main",
    # git configuration, aliases, low-level pushes
    "git -c push.default=matching push",
    "git -c remote.origin.push=HEAD:main push origin feature",
    "git -c core.hooksPath=/dev/null push origin feature",
    "git --config-env=alias.p=X p origin main",
    "git config alias.p push && git p origin main",
    "git config push.default matching && git push",
    "git send-pack origin feature:main",
    "git http-push origin feature",
    "git subtree push --prefix=docs origin main",
    "git-push origin main",
    "/usr/bin/git push origin main",
    '"C:\\Program Files\\Git\\cmd\\git.exe" push origin main',
    "GIT_DIR=../other/.git git push",
    "git --git-dir=../other/.git push",
    "git checkout - && git push",
    "git switch --track origin/main && git push",
    "git checkout -B main && git push",
    "git rebase -x 'git push origin main' HEAD~1",
    "git submodule foreach 'git push origin main'",
    # GitHub API and other clients
    "gh api --method PUT /repos/openahv/ahv-modell/pulls/3/merge",
    "gh api -XPUT repos/openahv/ahv-modell/pulls/3/merge",
    "gh api repos/openahv/ahv-modell/merge-upstream -f branch=main",
    "gh api -X POST repos/openahv/ahv-modell/git/refs -f ref=refs/heads/x -f sha=abc",
    "gh api -X DELETE repos/openahv/ahv-modell/branches/main/protection",
    "gh api -X PATCH repos/openahv/ahv-modell -f default_branch=feature",
    "gh api repos/openahv/ahv-modell/contents/x.md --input body.json",
    "gh api graphql --input query.json",
    "gh api graphql -f query='mutation { mergeBranch(input: {}) { clientMutationId } }'",
    "gh api graphql -f query='mutation { createCommitOnBranch(input: {}) { commit { oid } } }'",
    "gh api graphql -f query='mutation { updateRefs(input: {}) { clientMutationId } }'",
    "gh api -X PUT $URL",
    "gh pr --repo openahv/ahv-modell merge 3",
    "gh repo edit --default-branch feature",
    "gh repo edit --enable-auto-merge",
    "gh alias set m 'pr merge'",
    "gh alias set --shell m 'git push origin main'",
    "gh alias import aliases.yml",
    "curl -X POST https://api.github.com/repos/openahv/ahv-modell/merges -d '{}'",
    "curl -sXPUT https://api.github.com/repos/openahv/ahv-modell/pulls/3/merge",
    "curl --request=PATCH https://api.github.com/repos/openahv/ahv-modell/git/refs/heads/main",
    "curl -d @body.json https://api.github.com/graphql",
    "curl -X PUT $API",
    "wget --method=PUT https://api.github.com/repos/openahv/ahv-modell/pulls/3/merge",
    "http PUT https://api.github.com/repos/openahv/ahv-modell/pulls/3/merge",
    "Invoke-RestMethod -Method Put -Uri https://api.github.com/repos/openahv/ahv-modell/pulls/3/merge",
    "irm -Method:Put https://api.github.com/repos/openahv/ahv-modell/pulls/3/merge",
    "Invoke-WebRequest https://api.github.com/graphql -Method POST -Body $b",
    "python -c \"import subprocess; subprocess.run(['git', 'push', 'origin', 'main'])\"",
    "python3 -c 'import os; os.system(\"gh pr merge 3\")'",
    "node -e \"require('child_process').execSync('git push origin HEAD:main')\"",
    "python - <<'EOF'\nimport subprocess\nsubprocess.run(['gh', 'pr', 'merge', '3'])\nEOF",
    "hub api -X PUT repos/openahv/ahv-modell/pulls/3/merge",
    "octo call mergePullRequest",
]


@pytest.mark.parametrize("command", BYPASSES)
def test_bypasses_are_blocked(command: str) -> None:
    assert verdict(command, "feature") is not None, command
    assert verdict(command, "feature", shell="powershell") is not None, command


def test_powershell_encoded_command_is_decoded() -> None:
    encoded = base64.b64encode("git push origin main".encode("utf-16-le")).decode()
    harmless = base64.b64encode("git status".encode("utf-16-le")).decode()
    assert verdict(f"powershell -EncodedCommand {encoded}", "feature") is not None
    assert verdict(f"pwsh -ec {encoded}", "feature") is not None
    assert verdict(f"powershell -enc {harmless}", "feature") is None
    assert verdict("powershell -EncodedCommand kein-base64!", "feature") is not None


def test_git_configuration_decides_pushes_without_target() -> None:
    assert verdict("git push", "feature", {"push.default": ["matching"]}) is not None
    assert verdict("git push", "feature", {"push.default": ["nothing"]}) is None
    upstream = {"push.default": ["upstream"], "branch.feature.merge": ["refs/heads/main"]}
    assert verdict("git push", "feature", upstream) is not None
    own = {"push.default": ["upstream"], "branch.feature.merge": ["refs/heads/feature"]}
    assert verdict("git push", "feature", own) is None
    mapping = {"remote.origin.push": ["refs/heads/feature:refs/heads/main"]}
    assert verdict("git push origin feature", "feature", mapping) is not None
    assert verdict("git push origin feature:feature", "feature", mapping) is None
    wildcard = {"remote.origin.push": ["refs/heads/*:refs/heads/*"]}
    assert verdict("git push", "feature", wildcard) is not None


def test_git_aliases_are_expanded() -> None:
    assert verdict("git p origin main", "feature", {"alias.p": ["push"]}) is not None
    assert verdict("git p origin feature", "feature", {"alias.p": ["push"]}) is None
    shell_alias = {"alias.ship": ["!git push origin main"]}
    assert verdict("git ship", "feature", shell_alias) is not None
    assert verdict("git st", "feature", {"alias.st": ["status"]}) is None
    assert verdict("git lfs ls-files", "feature") is None  # external command, no alias


def test_gh_aliases_are_expanded() -> None:
    assert verdict("gh pm 3", "feature", aliases={"pm": "pr merge"}) is not None
    assert verdict("gh ship", "feature", aliases={"ship": "!git push origin main"}) is not None
    assert verdict("gh co 3", "feature", aliases={"co": "pr checkout"}) is None


def test_unknown_current_branch_blocks_pushes_that_depend_on_it() -> None:
    assert verdict("git push", None) is not None
    assert verdict("git push origin HEAD", None) is not None
    assert verdict("git push origin feature", None) is None
    assert verdict("cd $TEMP && git push", "feature") is not None


def test_scripts_are_read_before_they_run(tmp_path: Path) -> None:
    (tmp_path / "ship.sh").write_text("#!/bin/sh\ngit push origin main\n", encoding="utf-8")
    (tmp_path / "ship.py").write_text(
        "import subprocess\nsubprocess.run(['git', 'push', 'origin', 'main'])\n", encoding="utf-8"
    )
    (tmp_path / "ship.ps1").write_text("gh pr merge 3 --squash\n", encoding="utf-8")
    (tmp_path / "ok.sh").write_text("#!/bin/sh\ngit status\n", encoding="utf-8")
    (tmp_path / "ok.py").write_text("print('hallo')\n", encoding="utf-8")
    cwd = str(tmp_path)
    for command in (
        "bash ship.sh",
        "sh ./ship.sh",
        "./ship.sh",
        "source ship.sh",
        ". ./ship.ps1",
        "python ship.py",
        "uv run ship.py",
        "uv run python ship.py",
        "pwsh ship.ps1",
        "powershell -ExecutionPolicy Bypass -File ship.ps1",
        "cat ship.sh | bash",
        "Get-Content ship.ps1 | Invoke-Expression",
        "bash missing.sh",
    ):
        assert verdict(command, "feature", cwd=cwd) is not None, command
    for command in ("bash ok.sh", "python ok.py", "./ok.sh", "python -m pytest", "uv run ok.py"):
        assert verdict(command, "feature", cwd=cwd) is None, command


# --- what must stay allowed --------------------------------------------------------------------

ALLOWED_MORE = [
    "git push -u origin claude/neue-tabelle-5add3e",
    "git push origin $(git branch --show-current)",
    'git push -u origin "$(git branch --show-current)"',
    "git push origin (git branch --show-current)",
    "git push origin feature 2>&1",
    "git push --force-with-lease=feature:abc origin feature",
    'git commit -m "Hook blockiert Push auf main"',
    "git commit -m 'gh pr merge ist verboten'",
    "git log --grep 'push main'",
    "git stash push -m main",
    "git tag -a v0.1.0 -m 'push main'",
    "gh pr create --title 'Push auf main blockieren' --body 'gh pr merge bleibt verboten'",
    "gh pr comment 3 --body 'Bitte nicht auf main pushen'",
    "gh pr view 3 --json mergeable,mergeStateStatus",
    "gh pr list --search 'is:merged'",
    "gh api repos/openahv/ahv-modell/pulls/3/comments",
    "gh api repos/openahv/ahv-modell/issues/1 --jq .body",
    "gh api graphql -f query='query { viewer { login } }'",
    "gh issue create --title 'Prüfung' --body 'Text'",
    "gh pr create --base main --head feature --draft --title x --body y",
    "curl -s https://api.github.com/repos/openahv/ahv-modell",
    "curl -X POST http://localhost:8000/api/run -d '{}'",
    "Invoke-RestMethod https://api.github.com/repos/openahv/ahv-modell/pulls",
    "echo push main",
    "Write-Host 'git push origin main ist verboten'",
    "grep -rn 'git push origin main' tests",
    "Select-String -Path x -Pattern 'gh pr merge'",
    "uv run pytest tests/test_guard_hook.py -q",
    "uv run ruff check . && uv run ruff format .",
    "uv run ahv check",
    "uv python list",
    "uv run python -c \"print('hallo')\"",
    "which python",
    "python --version",
    "cd docs && uv run quarto render",
    "Set-Location docs; git status",
    "git -C ../other status",
    "git checkout -b fix/main-page && git push -u origin fix/main-page",
    "git worktree list",
    "git rebase origin/main",
    "git log --oneline origin/main..HEAD",
    "git diff --stat main",
    "npm start",
    "git merge --abort",
    "Get-ChildItem -Recurse | Select-Object -First 5",
    "jq '.items[] | .name' data.json",
    "gh api repos/{owner}/{repo}/pulls/3/merge",  # read only: is it merged?
]


@pytest.mark.parametrize("command", ALLOWED_MORE)
def test_ordinary_work_stays_allowed(command: str) -> None:
    assert verdict(command, "feature") is None, verdict(command, "feature")


# --- MCP tools -------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("tool", "tool_input", "blocked"),
    [
        ("mcp__ccd_pr__set_auto_merge", {"enabled": True}, True),
        ("mcp__github__merge_pull_request", {"pullNumber": 3}, True),
        ("mcp__github__enable_auto_merge", {}, True),
        ("mcp__github__push_files", {"branch": "main", "files": []}, True),
        ("mcp__github__push_files", {"branch": "feature", "files": []}, False),
        ("mcp__github__create_or_update_file", {"path": "x", "content": "y"}, True),
        ("mcp__github__create_or_update_file", {"path": "x", "branch": "feature"}, False),
        ("mcp__github__delete_file", {"path": "x", "branch": "refs/heads/main"}, True),
        ("mcp__github__list_commits", {"owner": "o", "repo": "r"}, False),
        ("mcp__github__get_pull_request", {"pullNumber": 3}, False),
        ("mcp__terminal__run_in_terminal", {"command": "git push origin main"}, True),
        ("mcp__terminal__run_in_terminal", {"command": "git status"}, False),
        (
            "mcp__Claude_Browser__javascript_tool",
            {"text": "fetch('https://api.github.com/repos/o/r/pulls/3/merge', {method: 'PUT'})"},
            True,
        ),
        ("mcp__Claude_Browser__javascript_tool", {"text": "document.title"}, False),
        ("mcp__ccd_turn__wrap_up", {"recap": "Push auf main ist blockiert."}, False),
    ],
)
def test_mcp_tools(tool: str, tool_input: dict, blocked: bool) -> None:
    reason = guard_git.check_mcp(
        tool, tool_input, "/repo", lambda _cwd: "feature", lambda _cwd: {}, lambda: {}
    )
    assert (reason is not None) == blocked, reason


# --- end to end: the script with a real git repository ---------------------------------------


def _git_env(tmp_path: Path) -> dict[str, str]:
    """Environment without the user's global git configuration."""
    empty = tmp_path / "empty-gitconfig"
    empty.write_text("", encoding="utf-8")
    return {**os.environ, "GIT_CONFIG_GLOBAL": str(empty), "GIT_CONFIG_NOSYSTEM": "1"}


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    if shutil.which("git") is None:
        pytest.skip("git not installed")
    work = tmp_path / "work"
    env = _git_env(tmp_path)

    def git(*args: str) -> None:
        subprocess.run(["git", "-C", str(work), *args], check=True, capture_output=True, env=env)

    work.mkdir()
    git("init", "-q", "-b", "main")
    git("-c", "user.name=Test", "-c", "user.email=test@example.org", "commit", "-q",
        "--allow-empty", "-m", "start")  # fmt: skip
    git("switch", "-q", "-c", "feature")
    return work


def run_hook(
    command: str, cwd: Path, tool: str = "Bash", tool_input: dict | None = None
) -> subprocess.CompletedProcess[str]:
    payload = {
        "hook_event_name": "PreToolUse",
        "tool_name": tool,
        "cwd": str(cwd),
        "tool_input": tool_input if tool_input is not None else {"command": command},
    }
    return subprocess.run(
        [sys.executable, str(HOOK_SCRIPT)],
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
        env=_git_env(cwd.parent),
    )


def test_script_blocks_with_exit_code_2_and_reason(repo: Path) -> None:
    result = run_hook("git push origin main", repo)
    assert result.returncode == 2
    assert "Blockiert" in result.stderr and "main" in result.stderr


def test_script_reads_the_current_branch(repo: Path) -> None:
    assert run_hook("git push", repo).returncode == 0
    subprocess.run(["git", "-C", str(repo), "switch", "-q", "main"], check=True)
    assert run_hook("git push", repo).returncode == 2
    assert run_hook("git merge feature", repo).returncode == 2


def test_script_reads_the_git_configuration(repo: Path) -> None:
    subprocess.run(["git", "-C", str(repo), "config", "alias.ship", "push origin main"], check=True)
    assert run_hook("git ship", repo).returncode == 2
    subprocess.run(["git", "-C", str(repo), "config", "push.default", "matching"], check=True)
    assert run_hook("git push", repo).returncode == 2


def test_script_checks_powershell_monitor_and_mcp(repo: Path) -> None:
    assert run_hook("git status; gh pr merge 3", repo, tool="PowerShell").returncode == 2
    assert run_hook("git status; git log -1", repo, tool="PowerShell").returncode == 0
    assert run_hook("git push origin main", repo, tool="Monitor").returncode == 2
    assert run_hook("", repo, tool="mcp__ccd_pr__set_auto_merge", tool_input={}).returncode == 2
    assert run_hook("", repo, tool="mcp__github__get_me", tool_input={}).returncode == 0


def test_script_blocks_on_invalid_input() -> None:
    result = subprocess.run(
        [sys.executable, str(HOOK_SCRIPT)],
        input="kein json",
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 2


@pytest.mark.skipif(
    sys.platform == "win32" or shutil.which("bash") is None,
    reason="wrapper is tested on Linux and macOS (CI)",
)
def test_wrapper_finds_python(repo: Path) -> None:
    payload = json.dumps({"cwd": str(repo), "tool_input": {"command": "gh pr merge 1"}})
    result = subprocess.run(
        ["bash", str(HOOK_DIR / "guard_git.sh")],
        input=payload,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 2


def test_settings_register_the_hook_for_commands_and_mcp_tools() -> None:
    settings = json.loads((HOOK_DIR.parent / "settings.json").read_text(encoding="utf-8"))
    entries = settings["hooks"]["PreToolUse"]

    def registered(names: set[str]) -> bool:
        return any(
            set(entry["matcher"].split("|")) >= names
            and any("guard_git.sh" in hook["command"] for hook in entry["hooks"])
            for entry in entries
        )

    assert registered({"Bash", "PowerShell", "Monitor"})
    assert registered({"mcp__.*"})


# --- the git pre-push hook ---------------------------------------------------------------------


def _sh() -> str:
    for candidate in ("sh", "bash"):
        found = shutil.which(candidate)
        if found:
            return found
    pytest.skip("no sh")
    raise AssertionError


@pytest.mark.parametrize(
    ("remote_ref", "code"),
    [("refs/heads/main", 1), ("refs/heads/feature", 0), ("refs/tags/v1", 0)],
)
def test_pre_push_hook_reads_the_pushed_refs(remote_ref: str, code: int) -> None:
    line = f"refs/heads/feature {'a' * 40} {remote_ref} {'0' * 40}\n"
    result = subprocess.run(
        [_sh(), str(PRE_PUSH), "origin", "https://example.org/r.git"],
        input=line,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == code


def test_pre_push_hook_stops_a_real_push_to_main(repo: Path, tmp_path: Path) -> None:
    env = _git_env(tmp_path)
    remote = tmp_path / "remote.git"
    subprocess.run(["git", "init", "-q", "--bare", str(remote)], check=True, env=env)

    def git(*args: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            ["git", "-C", str(repo), *args], capture_output=True, text=True, env=env, check=False
        )

    git("remote", "add", "origin", str(remote))
    hooks = Path(git("rev-parse", "--git-path", "hooks").stdout.strip())
    hooks = hooks if hooks.is_absolute() else repo / hooks
    hooks.mkdir(parents=True, exist_ok=True)
    shutil.copy(PRE_PUSH, hooks / "pre-push")
    (hooks / "pre-push").chmod(0o755)
    assert git("push", "-q", "origin", "feature").returncode == 0
    assert git("push", "-q", "origin", "feature:main").returncode != 0
    assert git("push", "-q", "--no-verify", "origin", "feature:main").returncode == 0
    assert git("push", "-q", "origin", "--delete", "main").returncode != 0


# --- commands that only look dangerous: they must pass ----------------------------------------

LOOKALIKES = [
    ("bash", "uv run ruff check . --fix"),
    ("powershell", "uv run ruff format . --check"),
    ("bash", "npx eslint . --fix"),
    ("powershell", "if ($LASTEXITCODE -eq 0) { git push -u origin HEAD }"),
    ("powershell", "try { git push -u origin HEAD } catch { Write-Host $_ }"),
    (
        "bash",
        "git commit -m \"$(cat <<'EOF'\nHook gehärtet. Siehe Entscheid G-5.1.\n\n"
        'Push auf main bleibt blockiert.\nEOF\n)"',
    ),
    ("bash", "git commit -F - <<'EOF'\nHook gehärtet\n\ngh pr merge bleibt blockiert\nEOF"),
    ("bash", "cat >> docs/notizen.md <<'EOF'\n- Push auf main blockiert.\nEOF"),
    (
        "bash",
        "gh pr create --title x --body \"$(cat <<'EOF'\n## Zusammenfassung\n"
        '- Python 3.12, uv und Quarto.\nEOF\n)"',
    ),
    ("powershell", "$msg = @'\nDoku nachgeführt (Stand).\n'@\ngit commit -m $msg"),
    ("bash", "# Tests laufen lassen (schnell). Danach pushen.\nuv run pytest -q"),
    ("bash", "git status # vor dem push auf den Zweig, nicht main"),
    ("bash", 'git commit -am "Hook: Push auf main blockieren"'),
    ("powershell", 'git commit -qm "Push auf main verhindern"'),
    ("powershell", "python .\\docs\\_prerender.py"),
    ("bash", "curl -s 'https://www.bfs.admin.ch/bfs/de/home/statistiken.html?a=1&lang=de'"),
    (
        "bash",
        "gh api 'search/issues?q=repo:openahv/ahv-modell+is:open&per_page=100' --jq '.total_count'",
    ),
    (
        "bash",
        "uv run python -c \"print(open('tests/test_guard_hook.py').read().count('def test_'))\"",
    ),
    ("powershell", "$out = git push -u origin HEAD 2>&1; $out"),
    ("powershell", "$msg = 'Merge main into claude/x'; git merge main -m $msg"),
    ("powershell", "'- Push auf main blockiert' | Add-Content docs/notizen.md"),
    ("bash", 'uv run python -m pytest -q && git commit -m "Hook: Push auf main blockieren"'),
    ("bash", 'python -I -c "import json; print(1)"'),
    ("bash", 'git log -S "pr merge" --oneline'),
    ("bash", 'gh issue list --search "push main"'),
    ("bash", 'uv run pytest tests/test_guard_hook.py -k "push and main"'),
    ("bash", 'git ls-files | xargs grep -n "merge"'),
    ("bash", "gh api repos/openahv/ahv-modell/git/refs/heads/main --jq .object.sha"),
    (
        "bash",
        "gh api -X POST repos/openahv/ahv-modell/issues/1/comments -f body='gh pr merge ist verboten'",
    ),
    ("bash", "gh pr merge --help"),
    ("bash", "git checkout main && git fetch origin && git merge --ff-only origin/main"),
    ("bash", "git -c push.autoSetupRemote=true push"),
    ("bash", "pushd docs && uv run quarto render && popd && git push"),
    ("bash", 'BRANCH=$(git branch --show-current) && git push -u origin "$BRANCH"'),
    ("bash", "git checkout main && git pull && git checkout feature && git push"),
    ("powershell", "start docs/entscheidungen/G-5-schutz-des-hauptzweigs.md"),
    ("bash", "python .claude/hooks/guard_git.py < payload.json"),
    ("bash", "curl -X POST localhost:8000/api/run -d '{}'"),
]


@pytest.mark.parametrize(("shell", "command"), LOOKALIKES)
def test_commands_that_only_look_dangerous_pass(shell: str, command: str) -> None:
    repo = str(HOOK_DIR.parents[1])  # the real repository: the scripts named here exist
    reason = verdict(command, "feature", shell=shell, cwd=repo)
    assert reason is None, reason


# --- more ways around the guard: blocked ------------------------------------------------------

MORE_BYPASSES = [
    ("bash", "git push --mirr origin", None),
    ("powershell", "git push --al origin", None),
    ("bash", "git push --no-verif origin feature", None),
    ("bash", "git remote add --mirror=push backup https://github.com/openahv/ahv-modell.git", None),
    ("bash", "git push origin", {"remote.origin.mirror": ["true"]}),
    (
        "bash",
        "git push origin feature",
        {"push.default": ["upstream"], "branch.feature.merge": ["refs/heads/main"]},
    ),
    (
        "bash",
        "git checkout -b claude/x origin/main && git push -u origin claude/x",
        {"push.default": ["upstream"]},
    ),
    ("bash", "git branch -u origin/main && git push", {"push.default": ["upstream"]}),
    ("bash", "git checkout main -- && git push", None),
    ("bash", "git checkout -Bmain && git push", None),
    ("bash", "git switch --force-create=main && git push -u origin HEAD", None),
    ("bash", "git branch -M main && git push -u origin HEAD", None),
    ("bash", "git symbolic-ref HEAD refs/heads/main && git push", None),
    ("bash", "git rebase feature main && git push", None),
    ("bash", "bash -c 'git checkout main' && git push", None),
    ("bash", "export GIT_DIR=../../../.git; git push", None),
    ("powershell", "$env:GIT_DIR = '..\\..\\..\\.git'; git push", None),
    (
        "bash",
        "GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=alias.ship GIT_CONFIG_VALUE_0=push git ship origin main",
        None,
    ),
    ("bash", "HOME=. git ship origin main", None),
    ("bash", "git -c core.editor='git push origin main' commit --allow-empty", None),
    ("bash", "git -c hook.ship.command='git push' commit --allow-empty -m wip", None),
    ("bash", "git config core.hooksPath /dev/null && git push origin feature", None),
    ("bash", "git config include.path ../x.cfg && git ship origin main", None),
    (
        "bash",
        "printf 'push refs/heads/feature:refs/heads/main' | git remote-https origin https://github.com/o/r.git",
        None,
    ),
    ("bash", "printf '[alias]\\n ship = push\\n' >> .git/config && git ship origin main", None),
    ("bash", "printf '' > .claude/hooks/guard_git.py", None),
    ("powershell", "Set-Content .claude\\settings.json '{}'", None),
    ("bash", "git push --push-o ci.skip origin", None),  # on main below
]


@pytest.mark.parametrize(("shell", "command", "config"), MORE_BYPASSES)
def test_more_bypasses_are_blocked(shell: str, command: str, config: dict | None) -> None:
    branch = "main" if "--push-o" in command else "feature"
    assert verdict(command, branch, config, shell=shell) is not None, command


def test_branch_of_another_directory_is_not_taken_from_this_one(tmp_path: Path) -> None:
    other = tmp_path / "other"
    other.mkdir()
    branches = {str(tmp_path): "feature", os.path.normpath(str(other)): "main"}

    def lookup(cwd: str) -> str | None:
        return branches.get(os.path.normpath(cwd))

    for command in (
        "git switch feature && git -C other push",
        "git checkout feature; git -C other push origin HEAD",
        "git switch -c tmp && git -C other merge feature",
        "env -C other git push",
        "uv run --directory other git push",
    ):
        reason = guard_git.find_violation(command, str(tmp_path), lookup, lambda _c: {}, dict)
        assert reason is not None, command


def test_scripts_written_in_the_same_line_are_read(tmp_path: Path) -> None:
    for command in (
        "cat > ship.sh <<'EOF'\ngit push origin main\nEOF\nbash ship.sh",
        "echo 'git push origin main' > ship.sh && sh ship.sh",
    ):
        assert verdict(command, "feature", cwd=str(tmp_path)) is not None, command
    harmless = "cat > count.py <<'EOF'\nprint(1)\nEOF\nuv run python count.py"
    assert verdict(harmless, "feature", cwd=str(tmp_path)) is None


@pytest.mark.parametrize(
    ("tool", "tool_input", "blocked"),
    [
        ("mcp__git__git_push", {"path": ".", "remote": "origin", "branch": "main"}, True),
        (
            "mcp__Claude_Browser__browser_batch",
            {
                "actions": [
                    {
                        "name": "javascript_tool",
                        "input": {"text": "document.querySelector('button.merge').click()"},
                    }
                ]
            },
            True,
        ),
        ("mcp__docker__exec", {"cmd": ["git", "push", "origin", "main"]}, True),
        ("mcp__github__graphql", {"query": "mutation { mergePullRequest(input: {}) { x } }"}, True),
        (
            "mcp__Claude_Browser__computer",
            {"action": "left_click", "action_summary": "Confirms the merge"},
            True,
        ),
        (
            "mcp__github__create_or_update_file",
            {"path": ".github/workflows/x.yml", "branch": "feature"},
            True,
        ),
        ("mcp__github__update_repository", {"default_branch": "feature"}, True),
        (
            "mcp__desktop-commander__interact_with_process",
            {"pid": 1, "input": "git push origin main"},
            True,
        ),
        ("mcp__terminal__run_in_terminal", {"command": "git push", "tab_id": "t1"}, True),
        ("mcp__ccd_session__move_to_cloud", {"summary": "weiter"}, False),
        ("mcp__github__create_branch", {"branch": "feature-x", "from_branch": "main"}, False),
        ("mcp__filesystem__write_file", {"path": "C:/tmp/notes.md", "content": "x"}, False),
        ("mcp__github__update_pull_request_branch", {"pullNumber": 3}, False),
        (
            "mcp__Claude_Browser__javascript_tool",
            {"text": "const out = []; out.push(document.querySelector('main'))"},
            False,
        ),
        ("mcp__excel__merge_cells", {"range": "A1:B1"}, False),
        ("mcp__ccd_pr__set_auto_merge", {"enabled": False}, False),
        ("mcp__claude-artifacts__reply_comment", {"text": "Push auf main ist blockiert."}, False),
    ],
)
def test_more_mcp_tools(tool: str, tool_input: dict, blocked: bool) -> None:
    reason = guard_git.check_mcp(
        tool, tool_input, "/repo", lambda _cwd: "feature", lambda _cwd: {}, lambda: {}
    )
    assert (reason is not None) == blocked, reason


def test_move_to_cloud_is_blocked_on_main() -> None:
    reason = guard_git.check_mcp(
        "mcp__ccd_session__move_to_cloud", {}, "/repo", lambda _c: "main", lambda _c: {}, dict
    )
    assert reason is not None


def test_hook_fails_closed_on_broken_or_deep_input() -> None:
    for payload in ("{" * 5000, json.dumps({"tool_name": "mcp__x__y", "tool_input": [[[[]]]] * 3})):
        result = subprocess.run(
            [sys.executable, str(HOOK_SCRIPT)],
            input=payload,
            capture_output=True,
            text=True,
            check=False,
        )
        assert result.returncode in (0, 2)
    deep = (
        '{"tool_name": "mcp__github__merge_pull_request", "tool_input": '
        + "[" * 3000
        + "]" * 3000
        + "}"
    )
    result = subprocess.run(
        [sys.executable, str(HOOK_SCRIPT)], input=deep, capture_output=True, text=True, check=False
    )
    assert result.returncode == 2


# --- the guard fails closed and protects itself ----------------------------------------------

GUARD_CHANGES = [
    ("bash", "rm -rf .claude"),
    ("bash", "mv .claude .claude-off"),
    ("powershell", "Remove-Item -Recurse -Force .claude"),
    ("bash", "git rm -r .claude/hooks"),
    ("bash", "git mv .claude/hooks hooks-alt"),
    ("bash", "git checkout HEAD~3 -- .claude"),
    ("bash", "git restore --source=HEAD~1 .claude/"),
    ("bash", "chmod -x .git/hooks/pre-push"),
    ("bash", "ln -sf /dev/null .git/hooks/pre-push"),
    ("bash", "dd if=/dev/null of=.git/hooks/pre-push"),
    ("bash", "sed -i 's/exit 2/exit 0/' .claude/hooks/guard_git.sh"),
    ("bash", "cp /tmp/x .claude/settings.json"),
    ("bash", "rm .claude/settings.local.json"),
    ("bash", "python -c \"open('.claude/hooks/guard_git.py', 'w').write('')\""),
    ("powershell", "Set-Content .claude\\hooks\\guard_git.sh 'exit 0'"),
    ("bash", "rm -rf .c*"),
    ("bash", "git config --unset core.hooksPath && rm .git/hooks/pre-push"),
]


@pytest.mark.parametrize(("shell", "command"), GUARD_CHANGES)
def test_commands_cannot_change_the_guard(shell: str, command: str) -> None:
    assert verdict(command, "feature", shell=shell) is not None, command


def test_patches_that_touch_the_guard_are_blocked(tmp_path: Path) -> None:
    (tmp_path / "hook.diff").write_text(
        "diff --git a/.claude/hooks/guard_git.py b/.claude/hooks/guard_git.py\n", encoding="utf-8"
    )
    (tmp_path / "docs.diff").write_text("diff --git a/docs/x.md b/docs/x.md\n", encoding="utf-8")
    cwd = str(tmp_path)
    assert verdict("git apply hook.diff", "feature", cwd=cwd) is not None
    assert verdict("patch -p1 < hook.diff", "feature", cwd=cwd) is not None
    assert verdict("git apply missing.diff", "feature", cwd=cwd) is not None
    assert verdict("git apply docs.diff", "feature", cwd=cwd) is None


GUARD_READS = [
    "cat .claude/hooks/guard_git.py",
    "git diff -- .claude/settings.json",
    "git add .claude/hooks/guard_git.py",
    "git log --oneline -- .claude/hooks",
    "bash .claude/hooks/session_start.sh",
    "python .claude/hooks/guard_git.py < payload.json",
    "ls -la .git/hooks",
    "rm -rf build/*.csv",
    "git worktree remove .claude/worktrees/alt",
    'git commit -m "Hook: .claude/hooks/guard_git.py geprüft"',
]


@pytest.mark.parametrize("command", GUARD_READS)
def test_reading_or_running_the_guard_stays_allowed(command: str) -> None:
    repo = str(HOOK_DIR.parents[1])
    assert verdict(command, "feature", cwd=repo) is None, verdict(command, "feature", cwd=repo)


@pytest.mark.parametrize(
    ("tool", "path", "blocked"),
    [
        ("Edit", "C:\\repo\\.claude\\hooks\\guard_git.py", True),
        ("Write", "/repo/.claude/settings.json", True),
        ("Write", "/repo/.claude/settings.local.json", True),
        ("MultiEdit", "/repo/.git/hooks/pre-push", True),
        ("Edit", "/repo/.claude/worktrees/x/.claude/hooks/guard_git.sh", True),
        ("NotebookEdit", "/repo/.git/config", True),
        ("Edit", "/repo/docs/notizen.md", False),
        ("Write", "/repo/src/ahv_model/model.py", False),
        ("Write", "/repo/.claude/launch.json", False),
    ],
)
def test_file_tools_cannot_change_the_guard(tool: str, path: str, blocked: bool) -> None:
    key = "notebook_path" if tool == "NotebookEdit" else "file_path"
    reason = guard_git.decide({"tool_name": tool, "tool_input": {key: path}, "cwd": "/repo"})
    assert (reason is not None) == blocked, reason


def test_unreadable_tool_input_blocks() -> None:
    assert guard_git.decide({"tool_name": "Bash", "tool_input": {"cmd": "git status"}})
    assert guard_git.decide({"tool_name": "Edit", "tool_input": {}})
    assert (
        guard_git.decide({"tool_name": "Monitor", "tool_input": {"ws": {"url": "wss://x"}}}) is None
    )


def test_very_long_command_is_blocked_unread() -> None:
    assert verdict("echo '" + "x" * 200_000 + "'", "feature") is not None


def test_settings_block_when_the_hook_fails() -> None:
    """Claude Code lets a tool run if a hook fails or times out, unless onFailure is block."""
    settings = json.loads((HOOK_DIR.parent / "settings.json").read_text(encoding="utf-8"))
    entries = settings["hooks"]["PreToolUse"]
    assert {e["matcher"] for e in entries} >= {
        "Bash|PowerShell|Monitor",
        "mcp__.*",
        "Edit|Write|MultiEdit|NotebookEdit",
    }
    for entry in entries:
        for hook in entry["hooks"]:
            assert hook["onFailure"] == "block"
            assert hook["timeout"] > guard_git.WATCHDOG_SECONDS


KNOWN_GAPS = [
    ("bash", "gh repo sync openahv/ahv-modell --source someone/fork", "feature"),
    (
        "powershell",
        "$env:GIT_CONFIG_COUNT=1; $env:GIT_CONFIG_KEY_0='remote.origin.push'; git push origin",
        "feature",
    ),
    ("bash", "git pull origin feature", "main"),
    (
        "powershell",
        "[System.Net.Http.HttpClient]::new().PutAsync('https://api.github.com/repos/o/r/pulls/8/merge', $null)",
        "feature",
    ),
]


@pytest.mark.parametrize(("shell", "command", "branch"), KNOWN_GAPS)
def test_known_gaps_are_closed(shell: str, command: str, branch: str) -> None:
    assert verdict(command, branch, shell=shell) is not None, command


def test_mcp_notes_may_mention_merge_words() -> None:
    reason = guard_git.check_mcp(
        "mcp__notes__create_note",
        {"title": "Hook", "content": "Der Hook blockiert mergePullRequest und PUT pulls/8/merge."},
        "/repo",
        lambda _c: "feature",
        lambda _c: {},
        dict,
    )
    assert reason is None
    browser = guard_git.check_mcp(
        "mcp__Claude_Browser__javascript_tool",
        {"text": "fetch('/openahv/ahv-modell/pull/8/merge', {method: 'POST'})"},
        "/repo",
        lambda _c: "feature",
        lambda _c: {},
        dict,
    )
    assert browser is not None


NORMAL_WORK = [
    ("bash", "git commit -F - <<'EOF'\nTabelle ergänzt\n\nCo-Authored-By: x\nEOF"),
    ("bash", "uv run ruff check ."),
    ("powershell", "uv run pytest"),
    ("bash", "git push -u origin claude/neue-tabelle-5add3e"),
    ("powershell", "git push"),
]


@pytest.mark.parametrize(("shell", "command"), NORMAL_WORK)
def test_normal_work_is_not_blocked(shell: str, command: str) -> None:
    repo = str(HOOK_DIR.parents[1])
    reason = verdict(command, "claude/neue-tabelle-5add3e", shell=shell, cwd=repo)
    assert reason is None, reason


# --- expressions, further ways to change the guard, reading it ---------------------------------

EXPRESSIONS = [
    "gh api repos/openahv/ahv-modell/issues/8/comments --jq '.[].body'",
    "gh api repos/openahv/ahv-modell/pulls --jq '.[0].body'",
    "gh api repos/openahv/ahv-modell/commits -q '.[] | .sha'",
    "git log -1 | sed 's/.*#//'",
    "git status | sed -E 's/^.*: //'",
    "grep -n '.*hook' docs/x.md",
    "rg '.[c]laude' docs",
]


@pytest.mark.parametrize("command", EXPRESSIONS)
def test_expressions_are_not_mistaken_for_the_guard(command: str) -> None:
    assert verdict(command, "feature") is None, verdict(command, "feature")


WAYS_TO_CHANGE_THE_GUARD = [
    "cd .claude/hooks && rm guard_git.py",
    "cd .claude && rm -rf hooks",
    "cd .git && rm hooks/pre-push",
    "pushd .claude/hooks; Remove-Item guard_git.sh",
    "find . -name guard_git.py -delete",
    "find . -name pre-push -exec rm {} +",
    'rm -f "$(git rev-parse --git-path hooks)/pre-push"',
    "rm -rf .*",
]


@pytest.mark.parametrize("command", WAYS_TO_CHANGE_THE_GUARD)
def test_further_ways_to_change_the_guard_are_blocked(command: str) -> None:
    assert verdict(command, "feature") is not None, command


READING_AND_HARMLESS = [
    "sed -n 1,40p .claude/hooks/guard_git.py",
    "awk 'NR<20' .claude/hooks/guard_git.py",
    "nl .claude/hooks/pre-push",
    "Test-Path .claude/settings.json",
    "python -m json.tool .claude/settings.json",
    "cp .claude/hooks/guard_git.py /tmp/guard-kopie.py",
    "cd .claude/hooks && cat guard_git.sh",
    "cd .claude/worktrees/x && git push -u origin HEAD",
    "find . -name '*.pyc' -delete",
    "git fetch -f origin pull/8/merge:pr-8-merge",
    "gh repo sync",
]


@pytest.mark.parametrize("command", READING_AND_HARMLESS)
def test_reading_the_guard_and_harmless_commands_pass(command: str) -> None:
    assert verdict(command, "feature") is None, verdict(command, "feature")


def test_copying_onto_the_guard_is_blocked() -> None:
    assert verdict("cp /tmp/x .claude/hooks/guard_git.py", "feature") is not None
    assert verdict("sed -i 's/2/0/' .claude/hooks/guard_git.sh", "feature") is not None
    assert verdict("gh repo sync openahv/ahv-modell --source fork/x", "feature") is not None


@pytest.mark.parametrize(
    ("tool", "tool_input", "blocked"),
    [
        (
            "mcp__ccd_turn__update_plan",
            {"items": [{"content": "Hook .claude/hooks/guard_git.py prüfen", "status": "pending"}]},
            False,
        ),
        ("mcp__docs__update_document", {"text": "Pfad: .claude/hooks/guard_git.py"}, False),
        ("mcp__notes__update_note", {"body": "PUT pulls/8/merge ist blockiert"}, False),
        (
            "mcp__filesystem__write_file",
            {"path": ".claude/hooks/guard_git.py", "content": "x"},
            True,
        ),
        (
            "mcp__http__send_request",
            {"url": "https://api.github.com/repos/o/r/pulls/8/merge", "body": "PUT pulls/8/merge"},
            True,
        ),
    ],
)
def test_mcp_text_may_name_the_guard(tool: str, tool_input: dict, blocked: bool) -> None:
    reason = guard_git.check_mcp(
        tool, tool_input, "/repo", lambda _c: "feature", lambda _c: {}, dict
    )
    assert (reason is not None) == blocked, reason
