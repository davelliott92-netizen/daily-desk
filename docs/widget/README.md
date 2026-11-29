# Daily Desk widget (Scriptable)

Shows **this week's 3 focus points** (from your weekly reset), and
optionally **today's 3**, on your iPhone or iPad Home Screen or Lock Screen.
Tapping the widget opens Daily Desk.

It's free and uses no AI. The widget simply reads the summary your app already
shares with your helper. iOS refreshes it roughly every 15–30 minutes.

## Set up (about 5 minutes, on your iPhone)

1. Install **Scriptable** (free) from the App Store.
2. In Safari, open
   https://raw.githubusercontent.com/davelliott92-netizen/daily-desk/main/docs/widget/daily-desk-widget.js
   Press and hold on the text, then **Select All → Copy**.
3. Open Scriptable, tap **+**, paste, and rename the script **Daily Desk**
   (tap the title at the top). Tap **Done**.
4. Tap the script once to run it. Enter your helper password (the `TOKEN`) when
   asked. It's saved in the iPhone's keychain. You should see a preview.
5. Add the widget:
   - **Home Screen:** long-press an empty area → **Edit → Add Widget** → Scriptable
     → **Medium** (week + today) or **Small** (week only) → Add. Then long-press
     the widget → **Edit Widget** → Script: **Daily Desk**.
   - **Lock Screen:** long-press the Lock Screen → **Customise → Lock Screen** →
     tap the widget area → Scriptable → the wide (rectangular) one → choose
     **Daily Desk**.
6. *(Optional)* In **Edit Widget → Parameter**, type `week` to show only the week,
   or `today` to show only today's 3.

## If it says…
- **"Nothing set yet" or "Set your 3 in the weekly reset":** do a weekly reset, or
  open Daily Desk once so it shares the latest summary.
- **"Wrong helper password":** run the script inside Scriptable to re-enter it.
  If it doesn't ask, delete and re-add the script.
- **"Could not reach the helper":** you're offline. It shows the last saved copy
  when it has one.
