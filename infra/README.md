# Demo infrastructure (AWS, optional)

One CloudFormation stack, `tangible-demo`, in `eu-north-1`:
- **Site**: private S3 bucket behind CloudFront (HTTPS, which phones need before they allow camera access).
- **Pairing relay**: WebSocket API Gateway + one Lambda + one DynamoDB table (items expire after 2 h). It forwards only WebRTC offers, answers and ICE candidates. Video goes directly from the phone to the screen over the local network and never reaches AWS.
- Throttled to 20 requests/s. Room codes are 6 random characters and a room holds at most 2 devices.

The game works without any of this (USB or laptop webcam on `localhost`). The stack only adds the phone-as-camera mode.

## Files
- `template.src.yaml` + `relay-lambda.js` → `node build-template.mjs` → `dist/template.yaml` (the Lambda is inlined).
- `deploy-policy.json`: least-privilege IAM policy for the deploying user, scoped to `tangible-demo-*` resources.

## Deploy (done through the AWS API MCP server, equivalent CLI shown)
```sh
node infra/build-template.mjs
aws cloudformation deploy --stack-name tangible-demo --template-file infra/dist/template.yaml --capabilities CAPABILITY_IAM
aws cloudformation describe-stacks --stack-name tangible-demo --query "Stacks[0].Outputs"
VITE_SIGNALING_URL=<SignalingUrl> pnpm --filter @tangible-app/card-game build
aws s3 sync apps/card-game/dist s3://<SiteBucket> --delete
aws cloudfront create-invalidation --distribution-id <DistributionId> --paths "/*"
```

## Remove everything
```sh
aws s3 rm s3://<SiteBucket> --recursive
aws cloudformation delete-stack --stack-name tangible-demo
```
