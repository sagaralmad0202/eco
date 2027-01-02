# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Build and install the native app for Google sign-in and Razorpay checkout

   ```bash
   npm run ios
   ```

For Android, use `npm run android` instead. Native Google sign-in and Razorpay's
payment sheet need this app-specific development build.

3. Start the development server

   ```bash
   npm run start:dev
   ```

Open the installed ECO development app on the simulator or device. Android shows
Google's account chooser; iOS uses Google's native sign-in flow.

To use Expo Go instead, run `npm start` and open the project in Expo Go.
Continue with Google uses Google's browser sign-in flow and returns to the app.
Expo Go doesn't have Razorpay's module, so checkout opens Razorpay's web page inside
the app instead (`src/components/checkout/razorpay-page.tsx`).

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

## Saved cards

Checkout's card screen (`src/components/checkout/add-card-screen.tsx`) sends card details straight
to Razorpay through `src/services/card-vault.ts`, using `react-native-customui`. It needs a native
build; Expo Go can't add cards. `patches/` fixes that package's iOS imports and stops it logging or
saving card details, so keep the `postinstall` script and re-check the patch when upgrading it.
