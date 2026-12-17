# Rail Journey Autofill 1.5.1 for Firefox

This archive contains the readable source for Firefox release 1.5.1. The add-on runs plain JavaScript, CSS and HTML. The build copies these files into the installation archive byte for byte.

## Reproduce the build

Use Python 3.10 or later on Linux, macOS or Windows. The release was packaged using Python 3.14.7 on macOS. The build needs only Python's standard library. [Python installation](https://www.python.org/downloads/)

1. Extract the source archive.
2. Open a terminal in the folder containing this README.
3. Run `python3 build.py` on Linux or macOS or `py -3 build.py` on Windows.
4. Compare the files inside `dist/Rail-Journey-Autofill-Firefox-1.5.1.zip` with the files inside the submitted installation archive. Compression output may vary across Python or zlib versions. All archived file contents are identical.

## Load for testing

Open `about:debugging#/runtime/this-firefox` in Firefox Desktop 142 or later. Choose **Load Temporary Add-on**, then select the built ZIP. Use **Guide** in the toolbar popup for the booking walkthrough.

## Reviewer notes

The extension stores profiles in the local browser. Optional login credentials use encrypted local storage. It fills those credentials only on IRCTC and leaves sign-in to the user. The manifest declares authentication and personally identifying information because the extension fills login and passenger data into IRCTC forms. Starting a booking can submit search criteria, select the saved train, proceed through the passenger and review pages, and open Paytm checkout when UPI was selected. IRCTC handles verification. The user approves payment in the gateway or completes it on IRCTC. There is no extension account or analytics service.
