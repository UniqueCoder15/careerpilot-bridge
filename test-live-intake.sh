#!/usr/bin/env bash

# Secure test script for CareerPilot Bridge — Job Intake endpoint
# Prompts for API key securely and sends a live test payload to http://localhost:3000/api/job-intake

# Prompt for the Bridge API key without echoing characters to the terminal
read -s -p "Enter your Bridge API Key: " BRIDGE_KEY
echo ""

# Verify input is not empty
if [ -z "$BRIDGE_KEY" ]; then
  echo "Error: Bridge API Key cannot be empty."
  exit 1
fi

ENDPOINT="http://localhost:3000/api/job-intake"
PAYLOAD='{"jobTitle":"Python Developer Intern","companyName":"Example Company","jobDescription":"Build Python applications and work with SQL and REST APIs.","jobUrl":"https://example.com/jobs/python-intern","location":"Remote"}'

echo "Sending job intake request to $ENDPOINT..."

# Send POST request using curl with properly quoted arguments (no heredoc)
# Captures response body and HTTP status code while keeping the key secret
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$ENDPOINT" \
  -H "Content-Type: application/json" \
  -H "X-Bridge-Key: $BRIDGE_KEY" \
  --data "$PAYLOAD")

# Separate response body from HTTP status code
HTTP_STATUS=$(echo "$RESPONSE" | tail -n1)
RESPONSE_BODY=$(echo "$RESPONSE" | sed '$d')

echo "----------------------------------------"
echo "HTTP Status: $HTTP_STATUS"
echo "Response Body:"
echo "$RESPONSE_BODY"
echo "----------------------------------------"
