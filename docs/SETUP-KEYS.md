# Setting up API keys (about 1 hour)

Until this is done, Anciana runs on built-in placeholders: template conversation, the phone's own voice, and typed answers. This guide switches on real speech and the LLM. Nothing in the code needs to change; it is all environment variables in `services/api/.env`.

Keep every key out of git. `.env` is already in `.gitignore`.

## 1. Azure account and resource group (10 min)

1. Sign in at [portal.azure.com](https://portal.azure.com) (a free account comes with credits).
2. Create a **resource group** named `anciana` in **Canada Central**. Keeping everything in Canada keeps health data in Canada.

## 2. Azure AI Speech (10 min)

1. In the resource group, create a **Speech** resource (search "Speech service"), region **Canada Central**, pricing tier **Free F0** for testing.
2. Open it, go to **Keys and Endpoint**, copy **Key 1** and the **Location/Region**.
3. In `services/api/.env`:
   ```
   SPEECH_PROVIDER=azure
   AZURE_SPEECH_KEY=<key 1>
   AZURE_SPEECH_REGION=canadacentral
   ```

## 3. Azure OpenAI (20 min)

1. Create an **Azure OpenAI** resource in the same resource group. Choose a Canada region (Canada East or Canada Central).
2. Open it in **Azure AI Foundry**, go to **Deployments**, and deploy a chat model.
   - Pick the deployment type **Standard** (regional). Avoid **Global** types: they may process data outside Canada.
   - If no chat model is offered as Standard in a Canada region, note which ones are offered and tell Claude in the Anciana thread. The code works with any chat model.
3. Copy the **endpoint** (`https://<name>.openai.azure.com`), a **key**, and the **deployment name**.
4. In `services/api/.env`:
   ```
   LLM_PROVIDER=azure
   AZURE_OPENAI_ENDPOINT=https://<name>.openai.azure.com
   AZURE_OPENAI_API_KEY=<key>
   AZURE_OPENAI_DEPLOYMENT=<deployment name>
   ```

## 4. Smoke test (10 min)

```bash
cd services/api
.venv/bin/uvicorn anciana.main:app --reload
curl localhost:8000/health
# expect: "llm":"azure","speech":"azure","server_tts":true
```

Then start the app (`cd apps/mobile && npm run web`), sign in as Eleanor and run a session. You should hear the neural voice, and the **Tap to answer** microphone button appears. If anything fails, the API logs say why and the session keeps working on the placeholders. Paste the log lines into the Anciana thread.

## 5. Optional: store test builds

- **Expo account** (free) at [expo.dev](https://expo.dev), then `npx eas-cli@latest login` for cloud builds.
- **Apple Developer Program** ($99 USD/year) for TestFlight.
- **Google Play Console** ($25 one-time) for an internal test track.

These are only needed to put the app on other people's phones. The web build and Expo Go cover demos.
