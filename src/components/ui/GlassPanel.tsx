import type { PropsWithChildren } from "react";
import { View, type ViewStyle } from "react-native";
import { colors } from "@/constants/theme";

type Props = PropsWithChildren<{
  style?: ViewStyle | ViewStyle[];
}>;

export const GlassPanel = ({ children, style }: Props) => (
  <View
    style={[
      {
        backgroundColor: colors.surface,
        borderColor: colors.outline,
        borderWidth: 1,
        boxShadow: "inset 0 1px 1px rgba(255,255,255,0.05)",
        overflow: "hidden"
      },
      style
    ]}
  >
    {children}
  </View>
);
