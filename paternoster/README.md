# Paternoster

Write the program that runs the lift in a hotel that is not quite right.

![Paternoster](paternoster.gif)

Sixteen nights in a haunted hotel. The guests want to go up and down. Some of them are guests in the ordinary sense. You write a short program in a tiny language, watch it run the lift, and fix it when it all goes wrong.

Then try to do it in fewer lines, with less power or in less time.

## In a browser

[Open it here](https://devjonny.github.io/midwinter-arcade/paternoster/), with nothing to install. On a phone you build the program from word buttons, because every word in the language is known. A big screen and a keyboard are still nicer for the later nights. The page in `web/` runs the same `.cs` file, compiled to WebAssembly.

## In a terminal

You need the .NET SDK, version 11.

```sh
dotnet run paternoster.cs
```

## Working on it

`dotnet run paternoster.cs -- --help` lists everything else. `solutions-spoilers/` holds a working program for every level.
