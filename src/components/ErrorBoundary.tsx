import { Component, type ErrorInfo, type ReactNode } from "react";
import { Text, View } from "react-native";
import { colors } from "@/constants/theme";

type Props = { children: ReactNode };
type State = { error: string | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, backgroundColor: colors.black, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Text selectable style={{ color: colors.danger, fontWeight: "700", fontSize: 18 }}>
            TubeVault hit an unexpected error.
          </Text>
          <Text selectable style={{ color: colors.textMuted, marginTop: 8, textAlign: "center" }}>
            {this.state.error}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}
