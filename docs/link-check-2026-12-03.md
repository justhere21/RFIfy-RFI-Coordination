# Link check — December 3, 2026

This audit covers the final links most likely to be submitted or referenced in the README. It does not treat local application paths as public URLs.

| Link | Result | Notes |
| --- | --- | --- |
| Private GitHub repository | Accessible to `LouisLin69` with write permission | Correct name is `RFIfy-RFI-Coordination`; anonymous requests correctly return 404 because the repository is private |
| Team website home | HTTP 200 | Public URL responded without redirecting to a different project |
| Team website data page | HTTP 200 | Public URL responded |
| Shared Google Slides | HTTP 200 | URL responded; confirm viewer permissions from a signed-out browser before Canvas submission |
| Final Google Doc | HTTP 200 and accessible through the connected account | The coordination tab still contains the obsolete `Teamify-RFI-Coordination` link |
| Passero source PDFs | HTTP 200 | July 3 log, July 7 log, and Addendum 3 responded |
| Willis ISD RFI log and addendum PDF | HTTP 200 | Two direct source PDFs responded; some district wrapper pages returned 403 to automated requests |
| Archived San Bruno sources | Automated requests timed out | These are research-archive links, not final active-project sources; manual browser recheck is recommended if retained |
| Final hosted application | Not available | The repository has no homepage URL or GitHub deployment record |
| Repository-relative Markdown links | Passed | 40 Markdown files checked; zero missing local targets |

## Submission blockers

1. Replace the old repository URL in the shared Google Doc with `https://github.com/justhere21/RFIfy-RFI-Coordination`.
2. Add and verify the final hosted Demo 5 URL.
3. Confirm the Google Slides sharing setting from a signed-out browser.

The link audit confirms reachability, not the accuracy or completeness of the content behind each URL.
