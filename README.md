<!-- Made by BUSY Bar Emulator from catalog.json. Edit it freely: once you change it, it is yours and is not made again. -->

# Sunclock

Sunclock puts a big clock next to a small pixel landscape whose sky follows the real one where you are: dawn colors, the sun climbing and setting, stars and the moon in its true phase at night, and the seasons on the ground. Everything is computed on the BUSY Bar, so no Internet is needed.

## Try it in 30 seconds

No setup needed: the place is guessed from the BUSY Bar's time zone (it can be set in the settings). No Internet needed.
1. Open the app: a clock beside a little window on today's real sky.
2. **Hold Start**: the whole day plays out, midnight to midnight, in about 40 seconds (sunrise, daylight, sunset, the moon). Any key stops it.
3. **Turn the wheel** to travel through the day half an hour at a time; it comes back to now after a few seconds.
4. **Press OK** for sunrise, sunset, day length and the moon on the back screen.

<img src="screenshots/front-2@8x.png" width="576" alt="Sunclock, the front display">
<img src="screenshots/front-3@8x.png" width="576" alt="Sunclock, the front display">
<img src="screenshots/front-1@8x.png" width="576" alt="Sunclock, the front display">
<img src="screenshots/back-1@8x.png" width="480" alt="Sunclock, the back display">

## How to use

- **Start**: Sun and moon times on the back display; hold it to see the whole day in forty seconds
- **Wheel turn**: Travel through the day, half an hour at a time; it comes back to now after a few seconds
- **Wheel press**: Back to now, or the sun and moon times on the back display
- **Back**: Quits

The place is guessed from the BUSY Bar's time zone, or set in the settings, with a 12 or 24-hour clock and how often the sky is redrawn.

## Settings

Change them in the BUSY Bar's local web interface.

- **Location**: Where the sun is computed for. In auto mode, the city of the BUSY Bar's time zone.
- **24-hour clock**: Default: on.
- **Show the date now and then**: Default: on.
- **Sky updates**: Default: Every half hour.

## Build and install

```sh
npm ci
npm run build         # dist/io.github.laitos-collab.sunclock.tgz
npm run app:install   # on a BUSY Bar connected over USB
```

Or open the folder in BUSY Bar Emulator and press Refresh.

## License

MIT: see [LICENSE](LICENSE).

Made for [BUSY Bar](https://busy.app).
