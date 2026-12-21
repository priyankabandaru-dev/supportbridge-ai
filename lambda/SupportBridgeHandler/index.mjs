
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import { LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";

const client = new DynamoDBClient({ region: "us-east-1" });
const db = DynamoDBDocumentClient.from(client);

const lambda = new LambdaClient({ region: "us-east-1" });

const lookupIntents = [
  "CheckInternetPlan",
  "InternetDown",
  "BillingInquiry"
];

// Retrieve a record from DynamoDB
async function getItem(tableName, key) {
  const result = await db.send(
    new GetCommand({
      TableName: tableName,
      Key: key
    })
  );

  return result.Item;
}

// Return a response to Lex or Lambda
function respond(event, message, data = {}, statusCode = 200) {
  if (event.invocationSource === "FulfillmentCodeHook") {
    return {
      sessionState: {
        sessionAttributes: event.sessionState.sessionAttributes || {},
        dialogAction: { type: "Close" },
        intent: {
          ...event.sessionState.intent,
          state: statusCode === 200 ? "Fulfilled" : "Failed"
        }
      },
      messages: [
        {
          contentType: "PlainText",
          content: message
        }
      ]
    };
  }

  return {
    statusCode,
    body: JSON.stringify({ ...data, message })
  };
}

// Let Lex continue the conversation
function delegate(event) {
  return {
    sessionState: {
      ...event.sessionState,
      dialogAction: { type: "Delegate" }
    }
  };
}

// Reuse Customer ID within the same session
function reuseCustomerID(event) {
  const intent = event.sessionState.intent;
  const slots = intent.slots || {};
  const customerId = event.sessionState.sessionAttributes?.CustomerID;

  if (customerId && customerId !== "UNKNOWN" && !slots.CustomerID?.value) {
    intent.slots = {
      ...slots,
      CustomerID: {
        shape: "Scalar",
        value: {
          originalValue: customerId,
          interpretedValue: customerId,
          resolvedValues: [customerId]
        }
      }
    };
  }

  return delegate(event);
}

// Validate the phone number for new connections
function validatePhoneNumber(event) {
  const intent = event.sessionState.intent;
  const slots = intent.slots || {};
  const phoneSlot = slots.PhoneNumber?.value;

  if (!phoneSlot) {
    return delegate(event);
  }

  const phone = String(
    phoneSlot.originalValue ?? phoneSlot.interpretedValue ?? ""
  ).replace(/[\s()-]/g, "");

  if (!/^\d{10}$/.test(phone)) {
    return {
      sessionState: {
        ...event.sessionState,
        dialogAction: {
          type: "ElicitSlot",
          slotToElicit: "PhoneNumber"
        },
        intent: {
          ...intent,
          state: "InProgress",
          slots: {
            ...slots,
            PhoneNumber: null
          }
        }
      },
      messages: [
        {
          contentType: "PlainText",
          content: "Sorry, that phone number is invalid. Please enter a valid 10-digit phone number, including the area code."
        }
      ]
    };
  }

  return delegate(event);
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD"
  }).format(amount);
}

function formatDate(date) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC"
  });
}

// Check current internet plan
function checkInternetPlan(event, customer) {
  const message =
    `Hello ${customer.firstName}. Your current internet plan is ${customer.planName}.`;

  return respond(event, message, {
    CustomerID: customer.CustomerID,
    firstName: customer.firstName,
    lastName: customer.lastName,
    phoneNumber: customer.phoneNumber,
    planName: customer.planName,
    city: customer.city
  });
}

// Check internet outage
async function checkOutage(event, customer) {
  const city = customer.city;

  if (!city) {
    return respond(
      event,
      "I couldn't find your service location. Please contact Technical Support.",
      {},
      422
    );
  }

  const outage = await getItem("Outages", { city });

  const status = String(outage?.outageStatus ?? "")
    .trim()
    .toLowerCase();

  let message = `Hello ${customer.firstName}. `;

  if (status === "active") {
    message += `There is currently an internet outage reported in ${city}. `;

    if (outage.estimatedResolution &&
        outage.estimatedResolution !== "N/A") {
      message += `The estimated restoration time is ${outage.estimatedResolution}, but this may change.`;
    } else {
      message += "Our technical team is investigating the issue.";
    }

  } else if (status === "no outage" || status === "resolved") {
    message += `There are currently no reported outages in ${city}. `;
    message += "Please try restarting your modem and router. ";
    message += "If the issue continues, our Technical Support team can assist you.";

  } else {
    message += `I couldn't confirm the outage status for ${city}. `;
    message += "Please contact Technical Support for assistance.";
  }

  return respond(event, message, {
    CustomerID: customer.CustomerID,
    firstName: customer.firstName,
    city,
    outageStatus: outage?.outageStatus ?? "Unknown",
    estimatedResolution: outage?.estimatedResolution ?? null
  });
}

// Retrieve customer billing details
async function checkBill(event, customer) {
  const bill = await getItem("Bills", {
    CustomerID: customer.CustomerID
  });

  if (!bill) {
    return respond(
      event,
      `Hello ${customer.firstName}. I couldn't find your current billing details. Please contact Customer Support.`,
      {},
      404
    );
  }

  const amount = formatCurrency(bill.billAmount);
  const balance = formatCurrency(bill.outstandingBalance);
  const dueDate = formatDate(bill.dueDate);

  const status = String(bill.paymentStatus ?? "")
    .trim()
    .toLowerCase();

  let message = `Hello ${customer.firstName}. `;

  if (status === "paid") {
    message += `Your current bill of ${amount} has been paid. `;
    message += `Your outstanding balance is ${balance}. `;
    message += "Thank you for your payment.";

  } else if (status === "overdue") {
    message += `Your bill of ${amount} was due on ${dueDate}. `;
    message += `Your outstanding balance is ${balance}. `;
    message += "Your payment is overdue. Please make a payment at your earliest convenience.";

  } else if (status === "unpaid") {
    message += `Your current internet bill is ${amount}, due on ${dueDate}. `;
    message += `Your outstanding balance is ${balance}. `;
    message += "Your payment is currently pending.";

  } else {
    message += `Your current bill is ${amount}. `;
    message += `Your outstanding balance is ${balance}. `;
    message += "I couldn't confirm your payment status. Please contact Customer Support.";
  }

  return respond(event, message, {
    CustomerID: customer.CustomerID,
    firstName: customer.firstName,
    planName: customer.planName,
    billAmount: bill.billAmount,
    dueDate: bill.dueDate,
    paymentStatus: bill.paymentStatus,
    outstandingBalance: bill.outstandingBalance,
    billingMonth: bill.billingMonth
  });
}

// NEW: Handle general questions using Bedrock
async function handleGeneralInquiry(event) {
  const question = event.inputTranscript || event.question;

  if (typeof question !== "string" || !question.trim()) {
    return respond(
      event,
      "Please tell me how I can help you.",
      {},
      400
    );
  }

  try {
    // Invoke the Bedrock Lambda and wait for its response
    const result = await lambda.send(
      new InvokeCommand({
        FunctionName: "SupportBridgeBedrockHandler",
        InvocationType: "RequestResponse",
        Payload: Buffer.from(
          JSON.stringify({ question })
        )
      })
    );

    // Convert the Lambda response into a JSON object
    const response = JSON.parse(
      Buffer.from(result.Payload).toString("utf-8")
    );

    // Check whether Bedrock returned a valid answer
    if (
      result.FunctionError ||
      response.statusCode !== 200 ||
      typeof response.answer !== "string" ||
      !response.answer.trim()
    ) {
      throw new Error("Bedrock response failed");
    }

    // Return the generated answer to Lex
    return respond(event, response.answer);

  } catch (error) {
    console.error("General inquiry error:", error);

    return respond(
      event,
      "Sorry, I'm unable to answer your question right now. Please contact Customer Support.",
      {},
      500
    );
  }
}

// Main Lambda handler
export const handler = async (event) => {
  const isLex = event.invocationSource === "FulfillmentCodeHook";

  const intentName =
    event.sessionState?.intent?.name ||
    event.intentName ||
    "CheckInternetPlan";

  console.log("Intent:", intentName);

  try {
    // Handle dialog code hooks
    if (event.invocationSource === "DialogCodeHook") {
      if (intentName === "NewConnection") {
        return validatePhoneNumber(event);
      }

      if (lookupIntents.includes(intentName)) {
        return reuseCustomerID(event);
      }

      return delegate(event);
    }

    // NEW: Route general questions to Bedrock
    if (intentName === "GeneralInquiry") {
      return await handleGeneralInquiry(event);
    }

    if (!lookupIntents.includes(intentName)) {
      return respond(event, "Unsupported intent", {}, 400);
    }

    // Read Customer ID from slot or session
    const rawCustomerId = isLex
      ? event.sessionState.intent.slots?.CustomerID?.value?.interpretedValue
        || event.sessionState.sessionAttributes?.CustomerID
      : event.CustomerID;

    const customerId = String(rawCustomerId ?? "")
      .replace(/\s+/g, "")
      .toUpperCase();

    if (!customerId) {
      return respond(event, "Please provide your Customer ID.", {}, 400);
    }

    const customer = await getItem("Customers", {
      CustomerID: customerId
    });

    if (!customer) {
      if (isLex) {
        event.sessionState.sessionAttributes = {
          ...event.sessionState.sessionAttributes,
          CustomerID: ""
        };
      }

      return respond(
        event,
        isLex
          ? "Sorry, I couldn't find that Customer ID."
          : "Customer not found",
        {},
        404
      );
    }

    // Store Customer ID after successful lookup
    if (isLex) {
      event.sessionState.sessionAttributes = {
        ...event.sessionState.sessionAttributes,
        CustomerID: customerId
      };
    }

    switch (intentName) {
      case "CheckInternetPlan":
        return checkInternetPlan(event, customer);

      case "InternetDown":
        return await checkOutage(event, customer);

      case "BillingInquiry":
        return await checkBill(event, customer);
    }

  } catch (error) {
    console.error("SupportBridge error:", error);

    const supportTeam = intentName === "InternetDown"
      ? "Technical Support"
      : "Customer Support";

    return respond(
      event,
      `Sorry, I'm unable to retrieve your information right now. Please contact ${supportTeam}.`,
      {},
      500
    );
  }
};
