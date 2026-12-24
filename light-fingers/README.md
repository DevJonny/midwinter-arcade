# Light Fingers

One thief, one night, a different museum every time. Nothing moves until you do.

![Light Fingers](light-fingers.gif)

Creep through a museum at night, take what you came for and get out of a window. There is no fighting. Guards decide their next step before you take yours, so the dots on the floor show exactly where their torches will reach.

Every museum has a name, and the same name always gives the same museum. Each one has been robbed unseen by the game before it is offered to you, and you can watch how afterwards.

## In a browser

[Open it here](https://devjonny.github.io/midwinter-arcade/light-fingers/), with nothing to install. It has buttons for phones. The page in `web/` runs the same `.cs` file, compiled to WebAssembly.

## In a terminal

You need the .NET SDK, version 11.

```sh
dotnet run lightfingers.cs
dotnet run lightfingers.cs -- brass-otter 1
```

## Working on it

`dotnet run lightfingers.cs -- --check 60` checks that every museum can be robbed unseen, and that the guards only go where the dots say. Run it after any change to the rules.
