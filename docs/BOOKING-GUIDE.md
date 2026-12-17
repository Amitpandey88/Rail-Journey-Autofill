# Booking guide

[Back to the project](../README.md) · [Install Rail Journey Autofill](../README.md#quick-start)

Open IRCTC Train Search and launch Rail Journey Autofill. The popup’s **Guide** also has a shorter walkthrough.

## Sign in to IRCTC

Open **Preferences → IRCTC Login Details**, enter your user ID and password, then choose **Fill Login** on an IRCTC booking page. **Save Data** keeps those details in this browser profile. You can also use **Autofill Now** while the IRCTC sign-in form is open.

When **Book Now** opens a sign-in prompt, the extension fills your saved login details and waits for you to complete sign-in. With **Auto-fill on page load** enabled, a sign-in form you open on IRCTC also receives the saved details. Complete any CAPTCHA or OTP and click **Sign In** on IRCTC.

## Set up a booking

1. In **Journey**, pick one of the three journey slots, **J1** to **J3**. Select the From and To stations by name or enter their exact IRCTC codes. Enter the travel date as DD/MM/YYYY, the train number, class and quota. Choose a specific class for automatic train selection.
2. In **Passengers**, enter each name as shown on ID. Use **Add** for another passenger. **Save current** creates a reusable profile for the passenger list, and **Load** brings a saved list into the current draft.
3. In **Preferences**, check your mobile number, payment mode, berth and insurance options. Open **IRCTC Login Details**, **Advanced Settings**, or **GST Details (Business Booking)** for the corresponding optional fields.
4. Click **Save Data** to keep the draft in this browser profile. Start from IRCTC Train Search and click **Autofill Now**. Review the journey and fare on IRCTC and complete any CAPTCHA or OTP shown by the site.

Use **Journey**, **Passengers** and **Preferences** at the top to jump to each section. **Save Data** and **Autofill Now** stay below the form as you scroll.

Automated login, search, passenger, review and payment steps have a two-second minimum. Steps that take longer continue as soon as their controls are ready. Train Results uses its normal Refresh, date selection and Book Now timing. CAPTCHA, OTP and manual clicks follow the normal IRCTC flow.

## Use the custom booking timer

1. On IRCTC, open **Custom booking time (IST)** above the action buttons. Select **Wait for this time after Autofill searches** and enter the booking date and time with seconds. The timer’s date is independent of the train’s travel date.
2. Click **Autofill Now** before the scheduled time. The extension fills and searches, then refreshes the saved train and class at the scheduled time. It selects the saved travel date once eligible availability loads and waits for **Book Now** to be enabled.
3. Keep the same IRCTC tab open. Reloading the page clears the active timer. Use **Cancel timer** to stop it from the popup.

The **Next Tatkal window** countdown follows the device time zone. The clock on the bottom left of the IRCTC page shows IST.

## When IRCTC asks you to retry

A temporary high-load error during class refresh triggers one retry after 1.5 seconds and, if needed, a second retry after 2 seconds. Each attempt uses the saved train and class. The extension follows longer waits stated by IRCTC. Search and **Book Now** use separate delays.

## Check out

With **UPI**, the extension opens the payment gateway and the gateway may show a QR code. With **IRCTC eWallet**, it can click **Add and Pay** or **Pay & Book** when IRCTC offers that control. Check the payment method and complete any confirmation or authentication IRCTC or the gateway requests.

The extension opens without an extension account. Bookings use your IRCTC account. **Auto-fill on page load** is optional in Preferences.

**Save Data** encrypts the booking draft, including any saved login details, with a key generated in this browser profile. Quick passenger profiles are stored separately in the browser. To upgrade a readable draft from an older version, open it and click **Save Data**. If the popup reports an older encrypted draft, re-enter the journey and login details and save them. Separately saved quick passenger profiles remain available.

[IRCTC terms](https://contents.irctc.co.in/en/Terms%20and%20conditions.pdf#page=7)

## Troubleshooting

| What you see | What to check |
| --- | --- |
| **Autofill Now** is unavailable | Open IRCTC Train Search in the current tab and reload it if you just installed or updated the extension. |
| The timer stopped after a reload | Set the booking time again and click **Autofill Now** before the chosen time. |
| Your Firefox extension disappeared | Load the ZIP again through **This Firefox → Load Temporary Add-on** in `about:debugging`. |
| The popup reports an older encrypted draft | Re-enter the journey and login details, then save the draft. Quick passenger profiles are available separately. |
