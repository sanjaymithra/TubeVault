import { MaterialIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable } from "react-native";
import { colors } from "@/constants/theme";

type Props = {
  icon: ComponentProps<typeof MaterialIcons>["name"];
  active?: boolean;
  onPress: () => void | Promise<void>;
  size?: number;
};

export const IconButton = ({ icon, active, onPress, size = 28 }: Props) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={({ pressed }) => ({
      transform: [{ scale: pressed ? 0.95 : 1 }],
      opacity: pressed ? 0.75 : 1
    })}
  >
    <MaterialIcons name={icon} size={size} color={active ? colors.primary : colors.textMuted} />
  </Pressable>
);
