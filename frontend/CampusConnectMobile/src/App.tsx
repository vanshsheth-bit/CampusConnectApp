import { NavigationContainer } from '@react-navigation/native';
import AppNavigator from './navigation/AppNavigator';
import { ThemeProvider } from './context/ThemeContext';
import { NotificationsProvider } from './context/NotificationsContext';

export default function App() {
  return (
    <ThemeProvider>
      <NotificationsProvider>
        <NavigationContainer>
          <AppNavigator />
        </NavigationContainer>
      </NotificationsProvider>
    </ThemeProvider>
  );
}