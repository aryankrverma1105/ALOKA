import type { ReactNode } from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion';

export const ALOKA_EASE = [0.22, 1, 0.36, 1] as const;

interface EditorialRevealProps extends HTMLMotionProps<'div'> {
  children: ReactNode;
  delay?: number;
  y?: number;
}

export function EditorialReveal({ children, delay = 0, y = 24, className = '', ...rest }: EditorialRevealProps) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? { opacity: 1 } : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: reduced ? 0 : 0.8, delay: reduced ? 0 : delay, ease: ALOKA_EASE }}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
