# Backtrack

Watch a .NET regular expression run, as a train on a railway.

![Backtrack](backtrack.gif)

Your pattern becomes a track and the matcher becomes a train. Step it forwards and backwards, see every wrong turning, and find out in plain words why it matched or didn't.

It warns about patterns that blow up on the wrong input, and checks its answer against the real Regex every time you change something.

## In a browser

[Open it here](https://devjonny.github.io/midwinter-arcade/backtrack/), with nothing to install. `?p=PATTERN&t=TEXT` in the address opens a pattern of your own. It uses the real .NET Regex there too, but on slower machinery, so times for a pattern that blows up are longer than your own program would see, and it gives up on one sooner. The page in `web/` runs the same `.cs` file, compiled to WebAssembly.

## In a terminal

You need the .NET SDK, version 11.

```sh
dotnet run backtrack.cs
dotnet run backtrack.cs -- '^\d+-\w+$' 'some text'
```

## Working on it

`dotnet run backtrack.cs -- check` compares its engine with the real one on random patterns.
