# Backtrack

Watch a .NET regular expression run, as a train on a railway.

![Backtrack](backtrack.gif)

Your pattern becomes a track and the matcher becomes a train. Step it forwards and backwards, see every wrong turning, and find out in plain words why it matched or didn't.

It warns about patterns that blow up on the wrong input, and checks its answer against the real Regex every time you change something.

## How to start

You need the .NET SDK, version 11.

```sh
dotnet run backtrack.cs
dotnet run backtrack.cs -- '^\d+-\w+$' 'some text'
```

## Working on it

`dotnet run backtrack.cs -- check` compares its engine with the real one on random patterns.
