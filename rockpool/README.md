# Rockpool

The programs running on your Mac, as creatures in a rock pool.

![Rockpool](rockpool.gif)

Busy programs swim, idle ones cling to the rocks, and one that is hogging the processor is hard to miss. Point at a creature to see what it is.

It only looks. It never stops, signals or changes another program. The demo shows a made-up Mac with everything it can do.

## How to start

You need the .NET SDK, version 10 or later.

```sh
dotnet run rockpool.cs
dotnet run rockpool.cs -- --demo
```

## Working on it

`dotnet run rockpool.cs -- --check` tests how it reads the machine and prints what it found.
