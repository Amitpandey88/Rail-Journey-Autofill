<div align="center">
  <img src="extension/icons/icon128.png" alt="" width="70" height="70">
  <h1>Rail Journey Autofill</h1>
  <p>Reusable journey profiles, passenger autofill and scheduled booking for IRCTC.</p>
  <p>
    <a href="https://github.com/Amitpandey88/Rail-Journey-Autofill/raw/main/downloads/Rail-Journey-Autofill-1.3.3.zip"><img alt="Download Chrome ZIP for v1.3.3" src="https://img.shields.io/badge/Chrome-v1.3.3-325F47?style=flat-square&amp;logo=googlechrome&amp;logoColor=white&amp;labelColor=223951"></a>
    <a href="https://github.com/Amitpandey88/Rail-Journey-Autofill/raw/main/downloads/Rail-Journey-Autofill-Firefox-1.3.3.zip"><img alt="Download Firefox ZIP for v1.3.3" src="https://img.shields.io/badge/Firefox-v1.3.3-D86D4D?style=flat-square&amp;logo=firefoxbrowser&amp;logoColor=white&amp;labelColor=223951"></a>
    <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-325F47?style=flat-square&amp;labelColor=223951"></a>
  </p>
  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="docs/BOOKING-GUIDE.md">Booking guide</a> ·
    <a href="#privacy-and-upgrades">Privacy and upgrades</a> ·
    <a href="#develop-locally">Build from source</a>
  </p>
  <img src="docs/images/booking-workspace.png" alt="Rail Journey Autofill journey editor and built-in booking guide with example data" width="852">
  <p><sub>Version 1.3.3 shown with a sample journey.</sub></p>
</div>

## Quick start

| Browser | Download | Install |
| --- | --- | --- |
| **Chrome** | [Chrome ZIP](https://github.com/Amitpandey88/Rail-Journey-Autofill/raw/main/downloads/Rail-Journey-Autofill-1.3.3.zip) | Extract the ZIP. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select the extracted `extension/` folder. |
| **Firefox 140+** | [Firefox ZIP](https://github.com/Amitpandey88/Rail-Journey-Autofill/raw/main/downloads/Rail-Journey-Autofill-Firefox-1.3.3.zip) | Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select the ZIP. Load it again after restarting Firefox. |

1. Open IRCTC Train Search. Launch Rail Journey Autofill from the browser toolbar or the train icon on the page.
2. Choose **J1**, **J2** or **J3**. Set the route, travel date, train number, class and quota. Add the passengers and check the payment mode.
3. Click **Save Data**, then **Autofill Now**. Check the booking details on IRCTC and complete any sign-in, CAPTCHA or OTP prompts.

The in-extension **Guide** opens without leaving your draft. The [booking guide](docs/BOOKING-GUIDE.md) also covers saved login, timer setup, retries and checkout.

## Booking workflow

| Feature | How it works |
| --- | --- |
| **Journey slots and quick profiles** | Switch between three journeys. Save and reload named passenger lists independently of the route. |
| **Login and passenger details** | Prefill your IRCTC user ID and password. Set berth, meal, insurance, mobile and optional GST details before you start. |
| **Custom IST timer** | Search ahead of time and refresh the selected train and class at your chosen booking time, down to the second. |
| **Availability and recovery** | Select the saved travel date and wait for **Book Now**. A temporary high-load response during class refresh can trigger a retry. |
| **Checkout** | Use your selected UPI or IRCTC eWallet flow. Verify the fare and follow confirmation prompts from IRCTC or the payment gateway. |

```mermaid
flowchart LR
    A["Saved journey"] --> B["Train search"]
    B --> C["Class and date"]
    C --> D["Passenger details"]
    D --> E["Review on IRCTC"]
    E --> F["UPI or eWallet"]
```

Review the permitted use of automated booking features before running them on IRCTC. [IRCTC terms](https://contents.irctc.co.in/en/Terms%20and%20conditions.pdf#page=7)

## Privacy and upgrades

**Save Data** encrypts the booking draft, including saved login details, with a non-exportable key generated in your browser profile. Quick passenger profiles are stored separately. Bookings use your IRCTC account.

For a readable draft from an older build, open it and click **Save Data** to upgrade it. If the popup reports an older encrypted draft, re-enter the journey and login details and save again. Your separately saved quick passenger profiles are available under **Passengers**.

## Develop locally

Chrome can load `extension/` directly. To prepare the Firefox build, use Node.js 20 or later.

```sh
node scripts/build-firefox.mjs
```

Load `dist/firefox/manifest.json` using Firefox’s **Load Temporary Add-on**.

| Source | Role |
| --- | --- |
| [Extension manifest](extension/manifest.json) | Browser permissions, popup and entry points |
| [Booking modules](extension/assets/) | Scheduling, login and retry behavior |
| [Profile vault](extension/assets/profile-vault.js) | Local key generation and encrypted draft storage |
| [Firefox build script](scripts/build-firefox.mjs) | Creates the Firefox build from the shared extension files |

Profile migration, login and checkout were tested with mock IRCTC pages in Chrome and Firefox.

## License

[MIT](LICENSE). Rail Journey Autofill is an independent project built on IRCTC Tatkal Autofill Assistant 1.3.3. [React license notice](licenses/react.txt).
