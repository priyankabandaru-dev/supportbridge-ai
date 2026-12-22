# DynamoDB demo data

These fictional records are repository test fixtures, not an export of live customer records. Names and phone numbers are synthetic; billing dates and outage statuses are fixed examples, not current service information. All attributes match the Lambda lookup schema.

| Table | Partition key (String) | Sample data |
| --- | --- | --- |
| Customers | CustomerID | customers.json |
| Outages | city | outages.json |
| Bills | CustomerID | bills.json |

The files contain plain JSON arrays, not DynamoDB AttributeValue or BatchWriteItem input. Create the three tables with the partition keys above and copy individual records into demo tables using the DynamoDB console or an SDK. Do not load these fixtures into a production table.

The application treats CustomerID as a lookup key for this demo; this is not customer authentication.
