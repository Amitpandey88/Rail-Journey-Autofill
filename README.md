<div align="center">
  <img src="extension/icons/icon128.png" alt="" width="70" height="70">
  <h1>Rail Journey Autofill</h1>
  <p>Reusable journey profiles, passenger autofill and scheduled booking for IRCTC.</p>
  <p>
    <a href="https://github.com/Amitpandey88/Rail-Journey-Autofill/raw/main/downloads/Rail-Journey-Autofill-1.3.3.zip"><img alt="Download Chrome ZIP for v1.3.3" src="https://img.shields.io/badge/Chrome-v1.3.3-325F47?style=flat-square&amp;logo=googlechrome&amp;logoColor=white&amp;labelColor=223951"></a>
    <a href="https://github.com/Amitpandey88/Rail-Journey-Autofill/raw/main/downloads/Rail-Journey-Autofill-Firefox-1.5.1.zip"><img alt="Download Firefox ZIP for v1.5.1" src="https://img.shields.io/badge/Firefox-v1.5.1-D86D4D?style=flat-square&amp;logo=firefoxbrowser&amp;logoColor=white&amp;labelColor=223951"></a>
    <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-325F47?style=flat-square&amp;labelColor=223951"></a>
  </p>
  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="docs/BOOKING-GUIDE.md">Booking guide</a> ·
    <a href="#privacy-and-upgrades">Privacy and upgrades</a> ·
    <a href="#develop-locally">Build from source</a>
  </p>
  <img src="docs/images/booking-workspace.png" alt="Rail Journey Autofill journey editor and built-in booking guide with example data" width="852">
  <p><sub>Chrome v1.3.3 shown with a sample journey.</sub></p>
</div>

## Quick start

| Browser | Download | Install |
| --- | --- | --- |
| **Chrome** | [Chrome ZIP](https://github.com/Amitpandey88/Rail-Journey-Autofill/raw/main/downloads/Rail-Journey-Autofill-1.3.3.zip) | Extract the ZIP. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select the extracted `extension/` folder. |
| **Firefox Desktop 142+** | [Firefox ZIP](https://github.com/Amitpandey88/Rail-Journey-Autofill/raw/main/downloads/Rail-Journey-Autofill-Firefox-1.5.1.zip) | Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select the ZIP. Load it again after restarting Firefox. |

Firefox v1.5.1 is currently under review on Mozilla Add-ons. The listing becomes available after approval. [Firefox Add-ons listing](https://addons.mozilla.org/en-US/firefox/addon/rail-journey-autofill/)

1. Open IRCTC Train Search and launch Rail Journey Autofill from the browser toolbar.
2. In **Firefox**, save a journey under **Journeys** and a group under **Passengers**. Select both in **Ready**, then click **Autofill Now**. Open **Privacy** to set up encrypted login storage.
3. In **Chrome**, choose **J1**, **J2** or **J3**, enter the journey and passengers, then click **Save Data** and **Autofill Now**.
4. Review the booking details and complete any sign-in, CAPTCHA or OTP on IRCTC.

Open **Guide** in either extension for timer setup, retries and checkout. The [Chrome booking guide](docs/BOOKING-GUIDE.md) is also available in this repository.

## Booking workflow

| Feature | How it works |
| --- | --- |
| **Journey and passenger profiles** | Switch between saved journeys. Save and reload named passenger lists independently of the route. |
| **Login and passenger details** | Prefill your IRCTC user ID and password. Set berth, meal, insurance, mobile and optional GST details before you start. |
| **Custom IST timer** | Search ahead of time and refresh the selected train and class at your chosen booking time, down to the second. |
| **Availability and recovery** | Select the saved travel date and wait for **Book Now**. A temporary high-load response during class refresh can trigger a retry. |
| **Checkout** | Open UPI checkout or select IRCTC eWallet. In Firefox, confirm eWallet payment on IRCTC. |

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

Firefox keeps saved profiles in the local browser and supports passphrase encryption for saved login details. It fills saved data into IRCTC's forms and uses IRCTC's verification and payment flow. The add-on has no account or analytics service.

In Chrome, **Save Data** encrypts the booking draft with a key generated in the browser profile. Quick passenger profiles are saved separately. To upgrade a readable Chrome draft, open it and click **Save Data**. An older locked draft may require re-entering the journey and login details.

## Develop locally

Use Python 3.10 or later to build Firefox v1.5.1. The script packages the readable HTML, CSS and JavaScript directly.

```sh
python3 firefox/build.py
```

Load `firefox/dist/Rail-Journey-Autofill-Firefox-1.5.1.zip` with **Load Temporary Add-on**. See the [Firefox build instructions](firefox/README.md) or download the [matching reviewer source ZIP](https://github.com/Amitpandey88/Rail-Journey-Autofill/raw/main/downloads/Rail-Journey-Autofill-Firefox-1.5.1-source.zip).

Chrome can load [extension/](extension/) directly. The Firefox v1.5.1 workflow was verified against mock IRCTC pages, including sign-in autofill, scheduled refresh, high-load retries, CAPTCHA pause and checkout handoff.

## License

[MIT](LICENSE). Rail Journey Autofill is an independent project. The Chrome v1.3.3 build incorporates components from IRCTC Tatkal Autofill Assistant 1.3.3. [React license notice](licenses/react.txt).
