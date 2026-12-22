# supportbridge-ai
AI-powered internet service provider contact center using Amazon Connect, Lex V2, AWS Lambda, DynamoDB and Amazon Bedrock RAG.

# SupportBridge AI — AWS Contact Center

AI-powered chat support for an Internet Service Provider (ISP), built with Amazon Connect, Amazon Lex V2, AWS Lambda, DynamoDB, and Amazon Bedrock.

## Project Overview

I built SupportBridge AI to explore how a cloud contact center can handle everyday customer requests through a combination of conversational AI, backend integrations, and live agent support.

The solution uses Amazon Lex V2 for structured customer journeys, DynamoDB for account-related information, and Amazon Bedrock for questions that require knowledge base retrieval. Amazon Connect manages the customer experience and transfers customers to the appropriate support team when self-service is not enough.

This is a hands-on portfolio project for a fictional ISP using synthetic customer records.

## Table of Contents

- [Business Problem](#business-problem)
- [Solution Architecture](#solution-architecture)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [How It Works](#how-it-works)
- [Example Customer Journeys](#example-customer-journeys)
- [Knowledge Base and RAG](#knowledge-base-and-rag)
- [AI Guardrails](#ai-guardrails)
- [Agent Routing](#agent-routing)
- [Monitoring and Notifications](#monitoring-and-notifications)
- [Repository Structure](#repository-structure)
- [Setup and Deployment](#setup-and-deployment)
- [Testing and Validation](#testing-and-validation)
- [Challenges and Solutions](#challenges-and-solutions)
- [Project Scope and Future Enhancements](#project-scope-and-future-enhancements)
- [What I Learned](#what-i-learned)
- [License](#license)

## Business Problem

Internet service providers frequently receive questions about monthly bills, existing plans, outages, slow internet, installation, and new connections. Many of these requests can be handled without a live representative, but the customer still needs an accurate answer and a clear way to reach the right team.

The purpose of SupportBridge AI is to demonstrate a self-service contact center that can:

- Retrieve customer-specific information instead of relying on hardcoded responses.
- Answer general service questions using the ISP's own support documents.
- Maintain conversational context so customers do not need to repeatedly enter their Customer ID.
- Route requests to Sales, Customer Service, or Technical Support.
- Monitor backend errors and control AI responses before they are delivered.

The project combines predictable business workflows with generative AI, rather than asking a language model to perform every customer lookup or routing decision.

## Solution Architecture

![SupportBridge AI architecture](architecture/supportbridge-architecture.png)

The architecture separates the chat channel, conversation management, backend data, generative AI, and human agent routing.

- **Amazon Connect** receives the chat, manages the flow, and handles queue transfers.
- **Amazon Lex V2** recognizes intents, collects slots, and maintains session attributes.
- **AWS Lambda** validates input, retrieves customer records, and invokes the Bedrock integration when needed.
- **Amazon DynamoDB** stores customer, billing, and outage records.
- **Amazon Bedrock** retrieves relevant information from the ISP knowledge base and generates responses.
- **Bedrock Guardrails** evaluate customer input and generated content.
- **CloudWatch and SNS** provide logging, alarms, and email notifications.

### Amazon Connect inbound chat flow

![Published inbound chat flow](connect/contact-flows/supportbridge-chat-flow.png)

The inbound flow supports the welcome message, Lex interaction, follow-up questions, transfers, fallback handling, and conversation termination.

## Key Features

### Customer self-service

- Current internet plan lookup.
- Billing amount, payment status, outstanding balance, and due date.
- Outage status and available restoration information based on the customer's city.
- New connection request with phone-number validation.
- Follow-up questions using the Customer ID from the current session.

### Generative AI

- Knowledge base-backed responses through Amazon Bedrock.
- Conversational and concise answers to common ISP questions.
- Input/output guardrails and contextual grounding checks.
- Safe handling of unsupported questions and unrelated requests.

### Contact center operations

- Three department-specific queues and agent routing profiles.
- Live agent chat and Quick Connect transfers.
- Error handling, conversation closure, and follow-up prompts.
- CloudWatch logging and SNS alarm notifications.

## Technology Stack

| Service | Role |
| --- | --- |
| Amazon Connect | Chat contact flows, queues, routing profiles, agent workspace, and transfers |
| Amazon Lex V2 | Intent recognition, slot collection, and dialog management |
| AWS Lambda (Node.js) | Validation, business logic, and Bedrock integration |
| Amazon DynamoDB | Customer, billing, and outage information |
| Amazon Bedrock | Knowledge base retrieval and generated responses |
| Amazon Bedrock Guardrails | Input safety, output safety, grounding, and relevance |
| Amazon S3 | Knowledge base source documents |
| Amazon CloudWatch | Application logs and Lambda alarms |
| Amazon SNS | Alarm email notifications |
| AWS IAM (Identity and Access Management) | Roles and policies for Lambda, DynamoDB, Bedrock, S3, and CloudWatch access |

## How It Works

### Structured customer inquiries

1. A customer starts a chat in Amazon Connect.
2. Connect sends the message to the Lex bot through the Get customer input block.
3. Lex identifies an intent and collects the required Customer ID or other slots.
4. The main Lambda function queries DynamoDB using the relevant partition key.
5. Lambda creates a response using the returned record and sends it back to Lex.
6. The contact flow allows the customer to ask another question or request an agent.

### General support questions

1. Lex identifies a general inquiry and invokes the main Lambda handler.
2. The main handler invokes a separate Bedrock Lambda function.
3. The Bedrock handler checks the question, retrieves relevant knowledge base content, and generates an answer.
4. The generated answer is evaluated using output guardrails, grounding, and relevance checks.
5. An approved response or a safe fallback is returned to the chat.

### Lambda functions

| Function | Responsibility |
| --- | --- |
| SupportBridgeHandler | Lex dialog and fulfillment hooks, phone validation, session management, DynamoDB lookups, and Bedrock handler invocation |
| SupportBridgeBedrockHandler | Knowledge base retrieval, answer generation, input/output guardrails, and contextual grounding |

### Lex intents and routing

| Lex intent | Outcome |
| --- | --- |
| `NewConnection` | Collect name and phone number; route to Sales |
| `CheckInternetPlan` | Retrieve the customer's current plan |
| `BillingInquiry` | Retrieve billing details and payment status |
| `InternetDown` | Retrieve the outage status for the customer's city |
| `GeneralInquiry` | Generate a knowledge-grounded answer with Bedrock |
| `SpeakToAgent` | Transfer to Customer Service |
| `TechnicalSupportAgent` | Transfer to Technical Support |
| `ContinueConversation` | Prompt for the next question |
| `EndConversation` | Close the conversation |
| `FallbackIntent` | Route to Customer Service |

## Example Customer Journeys

The following are representative demo conversations using fictional data. Wording may vary, especially for generated answers.

### 1. Internet plan and billing

| Speaker | Message |
| --- | --- |
| Customer | What is my current internet plan? |
| Bot | Please provide your Customer ID. |
| Customer | CUST001 |
| Bot | Your current internet plan is Ultra. |
| Bot | Is there anything else I can help you with today? |
| Customer | What is my outstanding balance? |
| Bot | Retrieves the bill and payment status for the same customer. |

The bot reuses the Customer ID from the session rather than requesting it again.

### 2. Internet outage

| Speaker | Message |
| --- | --- |
| Customer | My internet is down. |
| Bot | Please provide your Customer ID. |
| Customer | CUST001 |
| Bot | Retrieves the customer's city and looks up the local outage status. |

The response depends on the current test record in the Outages table.

### 3. AI-powered support

| Speaker | Message |
| --- | --- |
| Customer | What should I do if my internet is slow? |
| Bot | Try moving closer to your router, testing another device, and restarting your modem and router. If the problem continues, contact Technical Support. |

The Bedrock response is grounded in the knowledge base rather than customer account records.

### 4. Live agent assistance

| Speaker | Message |
| --- | --- |
| Customer | I want to speak to Technical Support. |
| Bot | Please wait while I connect you to a support representative. |
| Amazon Connect | Sets the Technical Support queue and transfers the chat. |

### 5. New connection and Sales transfer

The screenshots below show a successful customer chat test. Lex recognizes the new connection request, starts collecting customer details, and asks for confirmation before Amazon Connect transfers the conversation to Sales. The final screenshot shows the Sales agent joining the chat.

| New connection request | Successful Sales agent transfer |
| :---: | :---: |
| ![Lex recognizes a new connection request](docs/screenshots/new-connection.webp) | ![Sales agent joins the chat](docs/screenshots/sales-agent-transfer.webp) |

The intermediate customer phone-number collection screenshot is intentionally omitted for privacy.

## Knowledge Base and RAG

The knowledge base contains SupportBridge service information, including internet plans, installation policies, billing guidance, and troubleshooting instructions.

The source documents are uploaded to a private S3 bucket and synchronized with the Bedrock knowledge base. During a general inquiry, the Bedrock Lambda uses managed agentic retrieval to find relevant content and produce an answer based on that content.

This approach is called Retrieval-Augmented Generation (RAG). It allows the chatbot to use company documents rather than depending entirely on general model knowledge.

The knowledge base is for general service information. Customer bills, plans, and outage records are retrieved separately from DynamoDB.

## AI Guardrails

I implemented checks on both sides of the AI generation step.

| Check | Purpose |
| --- | --- |
| Input guardrail | Detects disallowed topics, prompt attacks, and sensitive information before the request reaches generation |
| Output guardrail | Evaluates the generated answer before delivery |
| Grounding | Checks whether the answer is supported by retrieved reference content |
| Relevance | Checks whether the generated answer addresses the user's question |

When a request or answer is blocked, the handler returns a polite redirect to SupportBridge services. If the necessary reference content is unavailable or processing fails, it returns a safe fallback or error.

One successful Lambda test recorded a grounding score of 0.99 and a relevance score of 1.00, both above the configured threshold of 0.70. These are results from one test, not overall accuracy or a production evaluation.

## Agent Routing

| Queue | Handles |
| --- | --- |
| Sales | New internet connection requests |
| Customer Service | General account assistance and agent requests |
| Technical Support | Connectivity issues requiring a representative |

Routing is controlled by Amazon Connect using Lex intent outcomes. Agent routing profiles define the queues available to each agent. Quick Connects allow agents to transfer a customer to another support destination when necessary.

## Monitoring and Notifications

CloudWatch logs were used throughout development to troubleshoot Lambda errors, Lex response handling, and Bedrock guardrail results.

CloudWatch alarms and an SNS email subscription were also configured to alert on selected Lambda metrics. An alarm email notification was successfully received during testing.

## Repository Structure

```text
supportbridge-ai/
├── architecture/             # Solution architecture diagram
├── connect/contact-flows/    # Chat flow JSON and visual export
├── lambda/
│   ├── SupportBridgeHandler/
│   └── SupportBridgeBedrockHandler/
├── lex/                      # Lex V2 version 11 configuration
├── dynamodb/                 # Fictional test records and table documentation
├── knowledge-base/           # ISP policy and troubleshooting documents
├── docs/
│   └── screenshots/          # New connection and Sales transfer demo
│       ├── new-connection.webp
│       └── sales-agent-transfer.webp
├── LICENSE
└── README.md
```

## Setup and Deployment

The repository contains application code, configuration exports, and sample data. AWS infrastructure is configured separately.

1. Create an Amazon Connect instance with the three queues, agents, routing profiles, and Quick Connects.
2. Create the DynamoDB tables and load the [synthetic sample records](dynamodb/README.md).

   | Table | String partition key |
   | --- | --- |
   | Customers | CustomerID |
   | Bills | CustomerID |
   | Outages | city |

3. Upload the knowledge documents to private S3 storage, configure and sync the Bedrock knowledge base, and publish the guardrail.
4. Deploy both Node.js Lambda handlers with compatible AWS SDK v3 dependencies, appropriate IAM permissions, and the handler entry point `index.handler`. The Bedrock SDK must include `AgenticRetrieveStreamCommand`. Set `KNOWLEDGE_BASE_ID`, `GUARDRAIL_ID`, and `GUARDRAIL_VERSION` on the Bedrock handler using your own resources.
5. Repackage the Lex export with `Manifest.json` and `SupportBridgeBot/` at the ZIP root, import the bot, build the locale, publish a version and alias, and configure the main Lambda as its code hook.
6. Replace the queue and Lex alias ARN placeholders in the exported contact flow, import it, review all mappings, and publish the chat flow.
7. Configure CloudWatch alarms and an SNS email subscription, then test the full chat journey.

## Testing and Validation

I tested the original AWS implementation using Lex and Lambda test events, Amazon Connect test chat, and agent workspaces.

| Test scenario | Expected behavior |
| --- | --- |
| Plan and billing inquiry | Returns the relevant customer record |
| Outage inquiry | Looks up the customer's city and outage status |
| Invalid Customer ID or phone number | Returns an error or requests valid input |
| Follow-up inquiry | Reuses the Customer ID |
| General support question | Returns a knowledge-grounded answer |
| Off-topic or unsafe input | Returns a safe redirection |
| Human agent and Quick Connect | Routes or transfers the chat to the appropriate team |
| CloudWatch alarm | Sends an SNS email notification |

The original implementation passed manual chat testing. Regression testing of the sanitized repository code is still pending.

## Challenges and Solutions

| Challenge | What I changed |
| --- | --- |
| Lex slot validation | Added a dialog code hook that validates the phone number and requests it again when the format is invalid. |
| Repeated Customer ID prompts | Stored the Customer ID in Lex session attributes only after a successful lookup and reused it in subsequent intents. |
| Generic or repetitive chat prompts | Adjusted the welcome and follow-up prompts and flow branches to make conversation continuation more natural. |
| Routing to the correct department | Created explicit Lex intents and mapped their branches to the appropriate Connect queue. |
| Unsupported AI answers | Used knowledge base retrieval, prompt instructions, and guardrail checks on input and output. |
| Observability | Used CloudWatch logs to troubleshoot integrations and configured alarms to send SNS email notifications. |

## Project Scope and Future Enhancements

The current release is focused on the end-to-end **chat** experience. It is a practical demonstration, not a production service.

- The original AWS chat implementation was tested manually. The sanitized repository source still requires a fresh deployment and regression test.
- The repository uses synthetic customer records and removes account-specific configuration from the shared flow and Bedrock code.
- A Customer ID lookup is not identity verification. For a real ISP, production authentication, authorization, and data privacy controls would be required.
- Voice and callback flows were explored but are not part of the validated chat release.
- Possible future extensions include Salesforce integration, automated deployments, and voice support. These are not implemented features of this release.

## What I Learned

Building this project helped me understand how traditional contact center concepts translate to a cloud-native architecture. I gained practical experience in:

- Building Amazon Connect flows and integrating a Lex V2 bot.
- Using dialog hooks, fulfillment hooks, and session attributes to manage conversations.
- Writing Node.js Lambda functions that handle validation, business rules, and backend data lookups.
- Integrating generative AI with a knowledge base and evaluating responses with Guardrails.
- Configuring queue-based routing, agent transfers, logging, and alerting.
- Separating application code, exported configurations, knowledge documents, and synthetic test data for version control.

## Author

**Priyanka Bandaru**

Cloud Contact Center | Amazon Connect | Conversational AI | AWS

Region: us-east-1

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
