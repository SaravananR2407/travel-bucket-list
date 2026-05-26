travel-bucket-list

✈️ Travel Bucket List - A cloud‑native web application to manage travel destinations using AWS serverless architecture.

A cloud-native web application to manage travel destinations, built with AWS serverless architecture.

🔗 Live Demo
[https://d1mm8459aczfi5.cloudfront.net]

📋 Features
- User authentication with AWS Cognito (sign-up, login, email verification)
- Create, Read, Update, Delete (CRUD) travel destinations
- Upload photos directly to S3 using pre-signed URLs
- "Add to my list" - copy destinations from other users to your personal list
- Private favourites (each user has their own favourites)
- Public feed with masked email display
- Search and filter destinations

🏗️ Tech Stack
Amazon S3: Static frontend hosting and photo storage
Amazon CloudFront: CDN, HTTPS and caching
AWS Cognito: User authentication and JWT
Amazon API Gateway: REST API endpoints
AWS Lambda: Backend logic (CRUD, copy, favourites)
AWS Lambda : Pre-signed URL generation
Amazon DynamoDB: TravelDestinations table and UserFavourites table
Amazon CloudWatch: Logging and monitoring
AWS Budgets: Cost control 

🏛️ Architecture
The application follows a serverless and event-driven architecture.

🔐 Security Features
- HTTPS enforced via CloudFront redirect
- Cognito authoriser on all write API methods
- JWT token validation per request
- Ownership checks on update/delete operations
- IAM least privilege for Lambda roles
- Pre-signed URLs 
- Actual project cost: $0.00 (within AWS Free Tier)

## 📁 Repository Structure
