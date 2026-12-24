# git dig

Any git repository, as an archaeological site. The lines of code that survive
today are the ground: each column is a slice of the files named along the
surface, sorted by age, newest on top and oldest at the bottom. Equal areas are
equal amounts of code. Finds glint in the soil, and each one comes with the git
command that proves it.

## Install (Apple silicon Mac)

    mkdir -p ~/.local/bin
    cp ~/Downloads/git-dig ~/.local/bin/
    chmod +x ~/.local/bin/git-dig
    xattr -d com.apple.quarantine ~/.local/bin/git-dig 2>/dev/null
    export PATH="$HOME/.local/bin:$PATH"    # add this to ~/.zshrc to keep it

git runs any program called `git-something`, so this now works in any repository:

    git dig

To build it yourself instead, with Go 1.24 or later: `go build` in `source/`.
There are no dependencies.

## Use

    git dig ~/code/thing      dig somewhere else
    git dig --rev v1.0        dig at a tag, branch or commit
    git dig -w                ignore whitespace-only changes when dating lines
    git dig --report          every find as Markdown, no screen (also --json)

Arrows move, tab goes to the next find, enter brushes it off or opens the file
underfoot, z opens a folder as its own site, p colours the ground by author, r
replays the ground being laid down, c is the catalogue, ? is help, q leaves.

## What it touches

It never writes to your repository and never uses the network. History commands
run in a small empty repository in `~/Library/Caches/git-dig` that borrows your
objects, and the survey is remembered there. Delete that folder at any time.

## What to know

- A very large repository is sampled first and filled in while you look. Until
  it finishes, finds about lines say how much has been surveyed.
- Dates and authors are exactly what `git blame` says, so a reformatting commit
  or a bulk import owns the lines it touched.
- Deletions, returns and "last touched" are read along the main line (first
  parents), as a project saw them land.
