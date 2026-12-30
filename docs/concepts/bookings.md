# Bookings and money

The rules are in `src/server/services/bookings.ts` and `payments.ts`.

## Status

| Status | Meaning | Can become |
| --- | --- | --- |
| Unassigned | Booked, with no room number yet | Assigned, Cancelled, No Show |
| Assigned | Has a room number | Unassigned, Checked in, Cancelled, No Show |
| Checked in | The guest is in the hotel | Checked out |
| Checked out | The stay is over | |
| Cancelled, No Show | The booking is closed and the room is free | |

## Rules

- A stay is 1 to 365 nights.
- A guest can check in from the check-in date until the check-out date (someone may arrive after midnight), and only when nobody else is still checked in to that room.
- The balance must be paid before check-out.
- Leaving early frees the room, but the booked nights stay on the invoice.
- Leaving late adds every extra night to the bill at the same rate, by the hotel's own calendar. Leaving later on the Check-Out Date itself costs nothing extra.
- While a guest is checked in, the room and the check-in date are fixed. **Exchange Room** moves them.
- A booking can be marked No Show only from its check-in date.

An edit window that was opened before someone else changed the dates, room or rate cannot be saved. It has to be opened again. For the other fields, only what the person changed is saved, so two people keep each other's changes.

Two people can work at the same moment. A service locks the booking or room it changes, and the database refuses a double booking even if a check was missed.

## What a guest owes

```text
total   = rate × nights + services − discount   (never below 0)
balance = total − payments
```

A cancelled or no-show booking has no balance. A payment can never be more than the balance.

## Payments and expenses

Payments are recorded by hand as Cash, Ebirr or Cbe. The app does not take money online. Each payment gets the hotel's next receipt number.

A saved payment or expense cannot be edited or deleted, so take care before saving. If the internet drops just after saving, Submit can be pressed again in the same window: the server knows it is the same payment (`once`) and saves it once. A **deposit** is a payment that does not belong to a booking.

## Uploading files

Guests and bookings can be uploaded as CSV files. If one row is wrong, the message names the row and nothing from the file is saved.

| File | Columns it must have | Most rows |
| --- | --- | --- |
| Guests | Name, Phone | 5,000 |
| Bookings | Customer Name, CheckIn, CheckOut, Category | 500 |

Dates are written as `2026-12-28`, and Category is the room type. Excel changes dates and long numbers when it saves a CSV file. Set those columns to Text before you type in them.

## Names on papers

Bill To starts as the guest's name. When a misspelled name is corrected, Bill To, Expenses and the Income Report follow it. Bill To stays when someone else pays, for example a company, or a group when one of its rooms gets the name of the real guest. Logs keep the name from the day they were written.
