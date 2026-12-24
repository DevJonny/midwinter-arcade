# Overhead

The real sky, right now, in your terminal.

![Overhead](overhead.gif)

Stand in a field and look up: stars, planets, the Moon and Jupiter's moons, where they really are at this minute. Press p to set your own town. It needs no connection.

Ask it about tonight and it says in a few lines whether it's worth going out, though it can't see your clouds.

## How to start

You need the .NET SDK, version 10 or later.

```sh
dotnet run overhead.cs
dotnet run overhead.cs -- tonight
```

## Working on it

`dotnet run overhead.cs -- check` compares its positions with NASA's. The sources and licences of all the data are listed at the top of `overhead.cs`. The star data block at the end is under CC BY-SA 4.0.
